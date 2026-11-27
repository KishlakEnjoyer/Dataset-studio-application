# Security

Use GitHub’s private vulnerability reporting if it is enabled for this repository. If reporting is unavailable, contact the repository maintainer privately. Include the affected version and platform, impact, and a minimal reproduction using synthetic data. Keep datasets and local session tokens out of reports.

Dataset Studio processes files locally. The backend binds to IPv4 loopback and requires a per-process bearer token. The desktop renderer reaches the API through Rust IPC. Exports require an explicit destination and exclusive file creation. The current threat model assumes a trusted OS user and an uncompromised desktop process.
