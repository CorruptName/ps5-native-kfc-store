"""Read the current numeric Store runtime-family report from PS5 FTP."""

import argparse
import ftplib
import re


MARKER = "/data/HomebrewTabRuntime/loaded.pid"
REPORT = "/user/data/KfcStoreProbe/runtime-family-visual.txt"
MAX_BYTES = 32 * 1024
FIELD = re.compile(r"([A-Za-z][A-Za-z0-9_]{0,63})=(-?[0-9]{1,20})\Z")
IMPORTANT = (
    "pid", "generation", "prelude_stage", "status_samples",
    "native_handoff_samples", "bootstrap_state", "bootstrap_reason",
    "bootstrap_family", "native_state", "native_delivery_armed",
    "native_action_attempt", "native_action_stage", "native_action_reason",
    "native_action_ready", "native_optional_attach_attempts",
    "native_optional_attach_ready", "native_cache_notify_attempts",
    "native_cache_notify_ready", "native_install_attached",
    "install_enabled", "catalog_items", "public_listener_active",
)


def read(ftp: ftplib.FTP, path: str) -> bytes:
    data = bytearray()

    def append(chunk: bytes) -> None:
        if len(data) + len(chunk) > MAX_BYTES:
            raise ValueError(f"report exceeded {MAX_BYTES} bytes: {path}")
        data.extend(chunk)

    ftp.retrbinary("RETR " + path, append, blocksize=4096)
    return bytes(data)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", required=True)
    parser.add_argument("--port", type=int, default=2121)
    parser.add_argument("--all", action="store_true",
                        help="print every bounded numeric field")
    args = parser.parse_args()
    with ftplib.FTP(timeout=8) as ftp:
        ftp.connect(args.host, args.port)
        ftp.login("anonymous", "anonymous@")
        before = read(ftp, MARKER)
        marker_time = ftp.sendcmd("MDTM " + MARKER)
        report = read(ftp, REPORT)
        report_time = ftp.sendcmd("MDTM " + REPORT)
        after = read(ftp, MARKER)
    if before != after:
        raise RuntimeError("ShellUI session changed during report read")
    if report_time < marker_time:
        raise RuntimeError("runtime-family report predates this ELF load")
    marker = re.fullmatch(rb"(\d+)\s+(\d+)\s*", before)
    if not marker:
        raise RuntimeError("invalid ShellUI marker")
    fields = {}
    for line in report.decode("ascii", "replace").splitlines():
        match = FIELD.fullmatch(line)
        if match:
            fields[match.group(1)] = match.group(2)
    if (fields.get("pid"), fields.get("generation")) != (
        marker.group(1).decode(), marker.group(2).decode()
    ):
        raise RuntimeError("runtime-family report is from an older session")
    for name in (fields if args.all else IMPORTANT):
        if name in fields:
            print(f"{name}={fields[name]}")


if __name__ == "__main__":
    main()
