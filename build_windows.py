"""Build a single x64 EXE in dist from a clean Windows build environment."""
from hashlib import sha256
from importlib.metadata import distribution
from pathlib import Path
import os
import platform
import sys

from optics import VERSION


def notices(destination):
    base = Path(sys.base_prefix)
    files = [("Python", base / "LICENSE.txt"), ("Tcl/Tk", base / "tcl/tk8.6/license.terms")]
    for name in ("numpy", "scipy"):
        dist = distribution(name)
        for entry in dist.files:
            if ".dist-info/" in str(entry) and "license" in entry.name.lower():
                files.append((f"{name} {dist.version} / {entry.name}", dist.locate_file(entry)))
    with destination.open("w", encoding="utf-8") as out:
        for label, path in files:
            out.write(f"\n=== {label} ===\n\n")
            out.write(path.read_text(encoding="utf-8", errors="replace"))


def build():
    if sys.platform != "win32" or platform.machine() != "AMD64" or sys.maxsize <= 2**32:
        raise SystemExit("Build on Windows with x64 Python 3.12.")
    from PyInstaller.__main__ import run

    root = Path(__file__).resolve().parent
    os.chdir(root)
    work = root / "build"
    work.mkdir(exist_ok=True)
    license_path = work / "ThirdPartyNotices.txt"
    notices(license_path)
    version_path = work / "version.txt"
    version = tuple(map(int, VERSION.split("."))) + (0,)
    version_path.write_text(f"""VSVersionInfo(
        ffi=FixedFileInfo(filevers={version},prodvers={version}),
        kids=[StringFileInfo([StringTable('040904B0',[
            StringStruct('FileDescription','Coupler Studio'),
            StringStruct('OriginalFilename','CouplerStudio.exe'),
            StringStruct('ProductName','Coupler Studio'),
            StringStruct('FileVersion','{VERSION}'),
            StringStruct('ProductVersion','{VERSION}')])]),
            VarFileInfo([VarStruct('Translation',[1033,1200])])])""", encoding="utf-8")
    assets = [arg for path in sorted((root / "web").iterdir())
              if path.suffix in {".html", ".js", ".css", ".svg"} and path.is_file()
              for arg in ("--add-data", f"{path}:web")]
    run(["--noconfirm", "--clean", "--onefile", "--windowed", "--noupx",
         "--name", "CouplerStudio", "--specpath", str(work),
         "--icon", str(root / "coupler.ico"), "--version-file", str(version_path),
         "--add-data", f"{root / 'coupler.ico'}:.", "--add-data", f"{license_path}:.",
         *assets, str(root / "windows_launcher.py")])
    exe = root / "dist/CouplerStudio.exe"
    checksum = sha256(exe.read_bytes()).hexdigest()
    exe.with_suffix(".exe.sha256").write_text(f"{checksum}  {exe.name}\n", encoding="ascii")
    print(exe, checksum)


if __name__ == "__main__":
    build()
