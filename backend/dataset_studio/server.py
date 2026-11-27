import argparse
import json
import os
import secrets
import socket
import sys
from threading import Thread

import uvicorn

from dataset_studio.main import create_app


def main():
    parser = argparse.ArgumentParser(description="Dataset Studio loopback API")
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--managed", action="store_true", help="Stop when parent stdin closes")
    parser.add_argument("--web-dev", action="store_true", help="Enable browser development uploads")
    args = parser.parse_args()
    token = os.environ.get("DATASET_STUDIO_TOKEN")
    if not token:
        if args.managed or args.web_dev:
            parser.error("DATASET_STUDIO_TOKEN is required in managed or web development mode.")
        token = secrets.token_urlsafe(32)
        print(f"Session token: {token}", file=sys.stderr)
    app = create_app(token, web_uploads=args.web_dev)
    config = uvicorn.Config(
        app,
        loop="asyncio",
        http="h11",
        ws="none",
        proxy_headers=False,
        access_log=False,
        log_level="critical",
        timeout_graceful_shutdown=2,
        limit_concurrency=24,
    )
    server = uvicorn.Server(config)

    def until_eof():
        while sys.stdin.buffer.read(4096):
            pass
        server.should_exit = True

    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind(("127.0.0.1", args.port))
        print(json.dumps({"port": listener.getsockname()[1]}), flush=True)
        if args.managed:
            Thread(target=until_eof, daemon=True).start()
        server.run(sockets=[listener])


if __name__ == "__main__":
    main()
