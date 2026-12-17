"""Compatibility aliases, not product display names. Never infer a checkpoint from a client path."""
MODEL_ALIASES={'arabic-sama-yolov8n':'arabic-yolov8n','arabic-sama-yolo11s':'arabic-yolo11s-main','arabic-yolo11s':'arabic-original-yolo11s'}
def canonical_model_id(value):
    return MODEL_ALIASES.get(value,value)
