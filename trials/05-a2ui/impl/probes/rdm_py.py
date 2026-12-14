import json, warnings
warnings.simplefilter("ignore")
from a2ui.core.processing import MessageProcessor, MessageProcessorOptions
from a2ui.core.basic_catalog import v1_0
CAT="https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json"
for root in ([1,2], "x", None, {"a":1}):
    p = MessageProcessor([v1_0.BasicCatalog()])
    p.process_messages([{"version":"1.0","createSurface":{"surfaceId":"s1","catalogId":CAT,"sendDataModel":True}}])
    p.process_messages([{"version":"1.0","updateDataModel":{"surfaceId":"s1","path":"/","value":root}}])
    try:
        out = p.get_renderer_data_model()
    except TypeError:
        out = p.get_renderer_data_model()
    except Exception as e:
        out = f"!{type(e).__name__}: {e}"
    print("python", json.dumps(root), "->", json.dumps(out, default=str))
