"""Windows entry point for the self-contained Coupler Studio release."""
import argparse
import json
import multiprocessing
import os
from http.client import HTTPConnection, HTTPException
from pathlib import Path
from threading import Thread
import tkinter as tk
from tkinter import messagebox

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"


def existing_studio(port, version, defaults):
    conn = HTTPConnection(HOST, port, timeout=2)
    try:
        conn.request("GET", "/schema")
        response = conn.getresponse()
        if response.status != 200:
            return False
        schema = json.loads(response.read(65536))
        return (isinstance(schema, dict) and schema.get("version") == version
                and schema.get("defaults") == defaults)
    except (OSError, HTTPException, ValueError):
        return False
    finally:
        conn.close()


def launch(root):
    from server import DEFAULTS, Handler, LocalServer, VERSION

    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8766)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()

    class QuietHandler(Handler):
        def log_message(self, *args):
            # A windowed executable has no console streams.
            pass

    def open_studio():
        try:
            os.startfile(url)
        except OSError:
            messagebox.showinfo("Coupler Studio", f"Open {url} in your browser.", parent=root)

    url = f"http://{HOST}:{args.port}/"
    try:
        server = LocalServer((HOST, args.port), QuietHandler)
    except OSError:
        if existing_studio(args.port, VERSION, DEFAULTS):
            if not args.no_browser:
                open_studio()
            return
        # A different program owns the normal port. Keep the binding local.
        server = LocalServer((HOST, 0), QuietHandler)

    with server:
        url = f"http://{HOST}:{server.server_port}/"
        bg = "#111123"
        root.title("Coupler Studio")
        root.iconbitmap(str(ROOT / "coupler.ico"))
        root.configure(bg=bg, padx=26, pady=20)
        root.resizable(False, False)

        def label(text, color, size, weight="normal"):
            tk.Label(root, text=text, bg=bg, fg=color,
                     font=("Segoe UI", size, weight)).pack(anchor="w")

        label(f"●   RUNNING ON THIS PC     /     v{VERSION}", "#72ecd5", 9, "bold")
        label("Coupler Studio", "#f6f5ff", 21, "bold")
        label(url, "#c9baff", 11)
        label("Keep this window open while using the simulator.", "#cccbe2", 10)
        actions = tk.Frame(root, bg=bg)
        actions.pack(fill="x", pady=(18, 8))
        for text, action, color, ink in [
            ("Open in browser", open_studio, "#c6b6ff", "#120f2b"),
            ("Exit", root.quit, "#302d49", "#ffffff"),
        ]:
            tk.Button(actions, text=text, command=action, bg=color, fg=ink,
                      relief="flat", cursor="hand2", padx=20, pady=7,
                      font=("Segoe UI", 10, "bold")).pack(side="left", padx=(0, 10))
        notices = ROOT / "ThirdPartyNotices.txt"
        if notices.is_file():
            tk.Button(root, text="Third-party notices", bg=bg, fg="#ada9ce",
                      relief="flat", cursor="hand2", font=("Segoe UI", 9),
                      command=lambda: os.startfile(notices)).pack(anchor="w")

        root.protocol("WM_DELETE_WINDOW", root.quit)
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            root.deiconify()
            if not args.no_browser:
                root.after(150, open_studio)
            root.mainloop()
        finally:
            server.shutdown()
            worker.join()


if __name__ == "__main__":
    multiprocessing.freeze_support()
    window = tk.Tk()
    window.withdraw()
    try:
        launch(window)
    except Exception as error:
        messagebox.showerror("Coupler Studio", f"Could not start the simulator.\n\n{error}",
                             parent=window)
        raise SystemExit(1)
    finally:
        window.destroy()
