"""Exercise the standalone packaged backend before publishing any desktop artifact."""

import argparse
import json
import os
import secrets
import socket
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen


def smoke(binary: Path):
    token = secrets.token_urlsafe(32)
    with subprocess.Popen(
        [str(binary.resolve()), "--managed"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
        env={**os.environ, "DATASET_STUDIO_TOKEN": token},
    ) as process:
        assert process.stdin is not None and process.stdout is not None
        with ThreadPoolExecutor(max_workers=1) as reader:
            try:
                line = reader.submit(process.stdout.readline).result(timeout=45)
                port = json.loads(line)["port"]

                def call(route, method="GET"):
                    request = Request(
                        f"http://127.0.0.1:{port}/api/v1/{route}",
                        method=method,
                        headers={"Authorization": f"Bearer {token}"},
                    )
                    with urlopen(request, timeout=3) as response:
                        return json.load(response)

                deadline = time.monotonic() + 10
                while True:
                    try:
                        assert call("health")["status"] == "ok"
                        break
                    except URLError:
                        if time.monotonic() > deadline:
                            raise
                        time.sleep(0.1)
                dataset = call("datasets/example", "POST")
                overview = call(f"datasets/{dataset['id']}/overview")
                assert dataset["row_count"] == 248
                assert overview["duplicate_rows"] == 8
                process.stdin.close()
                assert process.wait(timeout=12) == 0
                with socket.socket() as probe:
                    probe.settimeout(2)
                    assert probe.connect_ex(("127.0.0.1", port)) != 0
                print(
                    "Packaged sidecar loaded and profiled the example and stopped on EOF."
                )
            finally:
                if process.poll() is None:
                    process.kill()
                    process.wait(timeout=10)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("binary", type=Path)
    smoke(parser.parse_args().binary)
