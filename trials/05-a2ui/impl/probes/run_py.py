import json, sys, warnings, traceback
warnings.simplefilter("ignore")
from a2ui.core.processing import MessageProcessor, MessageProcessorOptions
from a2ui.core.validation import STRICT_VALIDATION, RELAXED_VALIDATION
from a2ui.core.basic_catalog import v1_0

S = json.load(open(sys.argv[1], encoding="utf-8"))
CAT = S["catalogId"]

def expand(step):
    k = step[0]
    if k == "CS": return {"version": "1.0", "createSurface": {"surfaceId": "s1", "catalogId": CAT}}
    if k == "UC": return {"version": "1.0", "updateComponents": {"surfaceId": "s1", "components": step[1]}}
    if k == "UDM": return {"version": "1.0", "updateDataModel": {"surfaceId": "s1", **step[1]}}
    if k == "DS": return {"version": "1.0", "deleteSurface": {"surfaceId": "s1"}}
    if k == "RAW": return json.loads(json.dumps(step[1]).replace('"CAT"', json.dumps(CAT)))
    raise ValueError(k)

def run(sc, mode):
    cfg = {"default": None, "strict": STRICT_VALIDATION, "relaxed": RELAXED_VALIDATION}[mode]
    errs = []
    p = MessageProcessor([v1_0.BasicCatalog()], options=MessageProcessorOptions(validation_config=cfg, error_handler=lambda e: errs.append(e)))
    out = []
    for i, st in enumerate(sc["steps"]):
        try:
            p.process_messages([expand(st)])
            out.append("ok")
        except Exception as e:
            out.append(f"{type(e).__name__}: {str(e)[:150]}")
    res = {"steps": out}
    codes = []
    for e in errs:
        ee = e.get("error", e)
        codes.append(ee.get("code"))
    if codes: res["errorCodes"] = codes
    s = p.model.get_surface("s1")
    if s is not None:
        if sc.get("read"):
            res["read"] = {}
            for path in sc["read"]:
                try: res["read"][path] = s.data_model.get(path)
                except Exception as e: res["read"][path] = f"!{type(e).__name__}: {e}"
        try:
            comps = getattr(s, "components_model", None) or getattr(s, "components", None)
            ids = None
            for attr in ("entries", "all", "components", "_components"):
                v = getattr(comps, attr, None)
                if v is not None:
                    v = v() if callable(v) else v
                    ids = sorted(list(v.keys())) if hasattr(v, "keys") else sorted([getattr(c, "id", str(c)) for c in v])
                    break
            res["componentIds"] = ids
        except Exception as e:
            res["componentIds"] = f"!{e}"
    else:
        res["surface"] = None
    return res

for sc in S["scenarios"]:
    for mode in ("default", "relaxed", "strict"):
        try:
            r = run(sc, mode)
        except Exception as e:
            r = {"crash": f"{type(e).__name__}: {e}"}
        print(json.dumps({"impl": "python", "mode": mode, "row": sc["row"], "name": sc["name"], **r}, ensure_ascii=False, default=str))
