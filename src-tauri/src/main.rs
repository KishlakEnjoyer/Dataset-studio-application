#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod backend;

use backend::{backend_request, backend_status, Backend};
use std::{io::Write, sync::Arc};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem, Submenu},
    Emitter, Manager, RunEvent,
};
use tauri_plugin_dialog::DialogExt;

#[derive(Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
enum Language {
    En,
    Ru,
}

impl Language {
    fn label(self, english: &'static str, russian: &'static str) -> &'static str {
        match self {
            Self::En => english,
            Self::Ru => russian,
        }
    }
}

fn native_menu(app: &tauri::AppHandle, language: Language) -> tauri::Result<Menu<tauri::Wry>> {
    let open = MenuItem::with_id(
        app,
        "open",
        language.label("Open Dataset…", "Открыть датасет…"),
        true,
        Some("CmdOrCtrl+O"),
    )?;
    let close = MenuItem::with_id(
        app,
        "close",
        language.label("Close Dataset", "Закрыть датасет"),
        true,
        None::<&str>,
    )?;
    let quit = PredefinedMenuItem::quit(app, Some(language.label("Quit", "Выйти")))?;
    let file = Submenu::with_items(
        app,
        language.label("File", "Файл"),
        true,
        &[&open, &close, &quit],
    )?;
    let copy = PredefinedMenuItem::copy(app, Some(language.label("Copy", "Копировать")))?;
    let paste = PredefinedMenuItem::paste(app, Some(language.label("Paste", "Вставить")))?;
    let select =
        PredefinedMenuItem::select_all(app, Some(language.label("Select All", "Выбрать всё")))?;
    let edit = Submenu::with_items(
        app,
        language.label("Edit", "Правка"),
        true,
        &[&copy, &paste, &select],
    )?;
    Menu::with_items(app, &[&file, &edit])
}

#[tauri::command]
fn set_native_language(
    window: tauri::WebviewWindow,
    language: Language,
    title: String,
) -> Result<(), String> {
    let app = window.app_handle();
    native_menu(app, language)
        .and_then(|menu| app.set_menu(menu))
        .and_then(|_| window.set_title(&title))
        .map_err(|_| "Could not update the native interface language.".into())
}

#[tauri::command]
async fn save_csv(
    window: tauri::WebviewWindow,
    name: String,
    content: String,
    language: Language,
) -> Result<bool, String> {
    if content.len() > 16 * 1024 * 1024 {
        return Err("The CSV export is too large.".into());
    }
    if name.is_empty() || name.len() > 512 || name.contains(['/', '\\', '\0']) {
        return Err("The proposed CSV file name is invalid.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let Some(destination) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title(language.label("Export selected rows", "Экспорт выбранных строк"))
            .set_file_name(name)
            .add_filter("CSV", &["csv"])
            .blocking_save_file()
        else {
            return Ok(false);
        };
        let path = destination
            .into_path()
            .map_err(|_| "Choose a local CSV file.")?;
        if !path.is_absolute()
            || !path
                .extension()
                .is_some_and(|ext| ext.eq_ignore_ascii_case("csv"))
        {
            return Err("Choose an absolute CSV path.".into());
        }
        // Exclusive creation protects every existing file, including the source.
        let mut file = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
            .map_err(|error| match error.kind() {
                std::io::ErrorKind::AlreadyExists => "This file already exists. Choose a new name.",
                _ => "Could not create the selected CSV file.",
            })?;
        if file.write_all(content.as_bytes()).is_err() {
            return Err("The CSV could not be written completely.".into());
        }
        Ok(true)
    })
    .await
    .map_err(|_| "The CSV export stopped unexpectedly.")?
}

fn main() {
    let backend = Arc::new(Backend::default());
    let launch = backend.clone();
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(backend.clone())
        .invoke_handler(tauri::generate_handler![
            backend_request,
            backend_status,
            set_native_language,
            save_csv
        ])
        .setup(move |app| {
            app.set_menu(native_menu(app.handle(), Language::En)?)?;
            app.on_menu_event(|app, event| {
                if let Some(window) = app.get_webview_window("main") {
                    match event.id().as_ref() {
                        "open" => {
                            let _ = window.emit("studio-open", ());
                        }
                        "close" => {
                            let _ = window.emit("studio-close", ());
                        }
                        _ => {}
                    }
                }
            });
            launch.start();
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("could not initialize Dataset Studio");
    app.run(move |_app, event| {
        if matches!(event, RunEvent::Exit) {
            backend.stop();
        }
    });
}
