"""Cómo llama el auditor a Claude: solo leer, y solo dentro de la carpeta de las fotos. No gasta plan (Claude es simulado).
  python zonas_verdes/test_claude.py
"""
import types

from test_adelanto import COPIAS, cargar


def probar(mod):
    llamadas = []

    def falso(cmd, **kw):
        llamadas.append((cmd, kw))
        return types.SimpleNamespace(stdout='{"structured_output": {"fotos": []}, "result": "{\\"fotos\\": []}"}', stderr="", returncode=0)

    original, mod.subprocess.run = mod.subprocess.run, falso
    try:
        mod._ejecutar_claude_plan("claude", "modelo-x", "hola", {"type": "object"}, "sis.txt", "C:/fotos")
    finally:
        mod.subprocess.run = original
    cmd, kw = llamadas[0]
    assert kw["cwd"] == "C:/fotos"
    assert "--tools" in cmd and cmd[cmd.index("--tools") + 1] == "Read", "falta --tools Read"
    for o in ("--restricted", "--safe-mode", "--strict-mcp-config", "--no-session-persistence", "--disable-slash-commands"):
        assert o in cmd, "falta " + o
    for o in ("--allowedTools", "--allowed-tools", "--add-dir", "--dangerously-skip-permissions"):
        assert o not in cmd, "sobra " + o


if __name__ == "__main__":
    fallas = 0
    for i, ruta in enumerate(COPIAS):
        try:
            probar(cargar(ruta, "motor_claude_%d" % i))
            print("ok", ruta)
        except AssertionError as e:
            fallas += 1
            print("FALLA", ruta, "-", e)
    raise SystemExit(1 if fallas else 0)
