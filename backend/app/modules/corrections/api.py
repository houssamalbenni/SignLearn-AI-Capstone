"""Bounded, structured-only correction endpoint; independent of recognition verdicts."""
from fastapi import APIRouter, Request
from pydantic import ValidationError
from ...core.errors import AppError
from .provider import CorrectionRequest, CorrectionResponse
router=APIRouter(prefix='/api/v1',tags=['Experimental corrections'])
@router.post('/corrections',response_model=CorrectionResponse)
async def corrections(request: Request):
    payload=bytearray()
    async for chunk in request.stream():
        payload.extend(chunk)
        if len(payload)>4096:
            raise AppError(413,'correction_too_large','Correction request is too large.')
    try:
        value=CorrectionRequest.model_validate_json(payload)
    except ValidationError:
        raise AppError(422,'invalid_request','Only structured measured differences are accepted.') from None
    return await request.app.state.corrections.correct(value)
