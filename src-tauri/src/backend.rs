use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    fmt::Write as _,
    io::{BufRead, BufReader},
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};
use uuid::Uuid;

#[derive(Clone, Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum Status {
    Starting,
    Ready,
    Failed { message: String },
}

#[derive(Clone)]
struct Session {
    client: reqwest::blocking::Client,
    port: u16,
    token: String,
}

#[derive(Default)]
pub struct Backend {
    child: Mutex<Option<Child>>,
    session: Mutex<Option<Session>>,
    failure: Mutex<Option<String>>,
    stopping: AtomicBool,
}

#[derive(Deserialize)]
struct Announcement {
    port: u16,
}

#[derive(Deserialize)]
#[serde(tag = "operation", rename_all = "snake_case")]
pub enum ApiRequest {
    Health,
    Current,
    Example,
    Preview {
        body: Value,
    },
    Import {
        body: Value,
    },
    Close {
        id: Uuid,
    },
    Overview {
        id: Uuid,
    },
    Rows {
        id: Uuid,
        body: Value,
    },
    Column {
        id: Uuid,
        column: u16,
    },
    Distribution {
        id: Uuid,
        column: u16,
        bins: u16,
        top: u16,
    },
    Cell {
        id: Uuid,
        row: u32,
        column: u16,
    },
    ExportRows {
        id: Uuid,
        body: Value,
    },
}

#[derive(Serialize)]
pub struct ApiResponse {
    status: u16,
    body: Value,
}

impl ApiRequest {
    fn route(self) -> (reqwest::Method, String, Option<Value>) {
        use reqwest::Method;
        match self {
            Self::Health => (Method::GET, "health".into(), None),
            Self::Current => (Method::GET, "datasets".into(), None),
            Self::Example => (Method::POST, "datasets/example".into(), None),
            Self::Preview { body } => (Method::POST, "datasets/preview".into(), Some(body)),
            Self::Import { body } => (Method::POST, "datasets/import".into(), Some(body)),
            Self::Close { id } => (Method::DELETE, format!("datasets/{id}"), None),
            Self::Overview { id } => (Method::GET, format!("datasets/{id}/overview"), None),
            Self::Rows { id, body } => (Method::POST, format!("datasets/{id}/rows"), Some(body)),
            Self::Column { id, column } => {
                (Method::GET, format!("datasets/{id}/columns/{column}"), None)
            }
            Self::Distribution {
                id,
                column,
                bins,
                top,
            } => (
                Method::GET,
                format!("datasets/{id}/columns/{column}/distribution?bins={bins}&top={top}"),
                None,
            ),
            Self::Cell { id, row, column } => (
                Method::GET,
                format!("datasets/{id}/rows/{row}/cells/{column}"),
                None,
            ),
            Self::ExportRows { id, body } => (
                Method::POST,
                format!("datasets/{id}/export/rows"),
                Some(body),
            ),
        }
    }
}

impl Session {
    fn request(&self, request: ApiRequest) -> Result<ApiResponse, String> {
        let (method, route, body) = request.route();
        let url = format!("http://127.0.0.1:{}/api/v1/{route}", self.port);
        let mut request = self.client.request(method, url).bearer_auth(&self.token);
        if let Some(body) = body {
            request = request.json(&body);
        }
        let response = request
            .send()
            .map_err(|_| "The local backend could not be reached.")?;
        let status = response.status().as_u16();
        let body = if status == 204 {
            Value::Null
        } else {
            response
                .json()
                .map_err(|_| "The local backend returned an invalid response.")?
        };
        Ok(ApiResponse { status, body })
    }
}

impl Backend {
    pub fn start(self: Arc<Self>) {
        thread::spawn(move || {
            if let Err(message) = self.launch() {
                eprintln!("event=backend_start_failed message={message:?}");
                self.stop();
                *self.failure.lock().unwrap() = Some(message);
            }
        });
    }

    fn launch(&self) -> Result<(), String> {
        let mut random = [0u8; 32];
        getrandom::fill(&mut random).map_err(|_| "Could not create a local session token.")?;
        let mut token = String::with_capacity(64);
        for byte in random {
            write!(&mut token, "{byte:02x}").unwrap();
        }
        let mut command = backend_command()?;
        command
            .arg("--managed")
            .env("DATASET_STUDIO_TOKEN", &token)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit());
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000);
        }
        let (pid, stdout) = {
            let mut owned = self.child.lock().unwrap();
            if self.stopping.load(Ordering::Acquire) {
                return Ok(());
            }
            let mut child = command
                .spawn()
                .map_err(|error| format!("Could not start Python: {error}"))?;
            let stdout = child
                .stdout
                .take()
                .ok_or("Could not read the backend startup signal.")?;
            let pid = child.id();
            *owned = Some(child);
            (pid, stdout)
        };
        let (tx, rx) = mpsc::sync_channel(1);
        thread::spawn(move || {
            let mut line = String::new();
            let mut output = BufReader::new(stdout);
            let signal = output
                .read_line(&mut line)
                .ok()
                .and_then(|_| serde_json::from_str::<Announcement>(&line).ok());
            let _ = tx.send(signal);
            let _ = std::io::copy(&mut output, &mut std::io::sink());
        });
        let signal = rx
            .recv_timeout(Duration::from_secs(35))
            .ok()
            .flatten()
            .ok_or("The backend did not announce its local port.")?;
        let client = reqwest::blocking::Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(1))
            .timeout(Duration::from_secs(90))
            .build()
            .map_err(|_| "Could not initialize the local API client.")?;
        let session = Session {
            client,
            port: signal.port,
            token,
        };
        let deadline = Instant::now() + Duration::from_secs(8);
        while Instant::now() < deadline {
            if self.stopping.load(Ordering::Acquire) {
                return Ok(());
            }
            if matches!(session.request(ApiRequest::Health), Ok(response) if response.status == 200)
            {
                *self.session.lock().unwrap() = Some(session);
                eprintln!("event=backend_ready port={} pid={pid}", signal.port);
                return Ok(());
            }
            thread::sleep(Duration::from_millis(80));
        }
        Err("The local backend did not pass its health check.".into())
    }

    pub fn status(&self) -> Status {
        if let Some(message) = self.failure.lock().unwrap().clone() {
            return Status::Failed { message };
        }
        let mut child = self.child.lock().unwrap();
        if let Some(child) = child.as_mut() {
            if !matches!(child.try_wait(), Ok(None)) {
                return Status::Failed {
                    message: "The backend exited. Restart Dataset Studio.".into(),
                };
            }
        }
        if self.session.lock().unwrap().is_some() {
            Status::Ready
        } else {
            Status::Starting
        }
    }

    pub fn stop(&self) {
        self.stopping.store(true, Ordering::Release);
        let Some(mut child) = self.child.lock().unwrap().take() else {
            return;
        };
        drop(child.stdin.take());
        let deadline = Instant::now() + Duration::from_secs(4);
        while Instant::now() < deadline {
            if matches!(child.try_wait(), Ok(Some(_))) {
                return;
            }
            thread::sleep(Duration::from_millis(40));
        }
        let _ = child.kill();
        let _ = child.wait();
    }
}

fn backend_command() -> Result<Command, String> {
    if cfg!(feature = "custom-protocol") {
        let desktop =
            std::env::current_exe().map_err(|_| "Could not locate the desktop binary.")?;
        let mut path = desktop.with_file_name("dataset-studio-backend");
        if cfg!(target_os = "windows") {
            path.set_extension("exe");
        }
        return Ok(Command::new(path));
    }
    let backend = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../backend");
    let python = backend.join(if cfg!(target_os = "windows") {
        ".venv/Scripts/python.exe"
    } else {
        ".venv/bin/python"
    });
    let mut command = Command::new(python);
    command
        .current_dir(backend)
        .args(["-m", "dataset_studio.server"]);
    Ok(command)
}

#[tauri::command]
pub fn backend_status(backend: tauri::State<'_, Arc<Backend>>) -> Status {
    backend.status()
}

#[tauri::command]
pub async fn backend_request(
    request: ApiRequest,
    backend: tauri::State<'_, Arc<Backend>>,
) -> Result<ApiResponse, String> {
    let session = backend
        .session
        .lock()
        .unwrap()
        .clone()
        .ok_or("The backend is still starting.")?;
    tauri::async_runtime::spawn_blocking(move || session.request(request))
        .await
        .map_err(|_| "The local backend request stopped unexpectedly.")?
}
