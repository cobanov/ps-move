"""TouchDesigner Script TOP. Keep airpaint.py next to AirPaint.toe."""
import importlib.util
from pathlib import Path
import traceback

_paint = None

def onSetupParameters(scriptOp):
    return

def onPulse(par):
    return

def onGetCookLevel(scriptOp):
    return CookLevel.WHEN_USED

def onCook(scriptOp):
    global _paint
    try:
        if _paint is None:
            path = Path(project.folder) / 'airpaint.py'
            spec = importlib.util.spec_from_file_location('move_airpaint', str(path))
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            _paint = module.Painting()
        _paint.poll()
        scriptOp.copyNumpyArray(_paint.render()[::-1].copy())
    except Exception:
        scriptOp.addError(traceback.format_exc())

