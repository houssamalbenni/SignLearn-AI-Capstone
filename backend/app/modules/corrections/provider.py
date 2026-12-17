"""Structured corrections. Rules default; optional loopback-only Ollama phrasing."""
from typing import Literal, Protocol
import asyncio
import json
import httpx
from pydantic import BaseModel, ConfigDict, Field

class MeasuredDifference(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    kind: Literal['extend', 'bend', 'thumb-position', 'spacing', 'orientation']
    finger: Literal['thumb', 'index', 'middle', 'ring', 'pinky'] | None = None
    measured: float = Field(ge=-360, le=360)
    reference: float = Field(ge=-360, le=360)

class CorrectionRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    target_id: str = Field(pattern=r'^letter\.(arabic|english)\.[a-z-]{1,20}$')
    language: Literal['ar', 'en']
    differences: list[MeasuredDifference] = Field(max_length=5)

class StructuredCorrectionAdapter(Protocol):
    """Future authorized provider may verbalize this schema, never decide correctness.

    Payload has no image/video/identity/free-text fields. No implementation makes
    external calls. Provider configuration and approval are required separately.
    """
    async def verbalize(self, request: CorrectionRequest) -> list[str]: ...

class RuleBasedCorrectionAdapter:
    async def verbalize(self, request: CorrectionRequest) -> list[str]:
        fingers_en={'thumb':'thumb','index':'index finger','middle':'middle finger','ring':'ring finger','pinky':'little finger'}
        fingers_ar={'thumb':'إبهامك','index':'سبّابتك','middle':'إصبعك الوسطى','ring':'إصبعك البنصر','pinky':'إصبعك الخنصر'}
        tips=[]
        for diff in request.differences[:2]:
            if diff.kind in ('extend','bend'):
                if diff.finger is None:
                    continue
                if request.language=='ar':
                    tips.append(('حاول مدّ ' if diff.kind=='extend' else 'حاول ثني ')+fingers_ar[diff.finger]+' أكثر.')
                else:
                    tips.append(('Straighten your ' if diff.kind=='extend' else 'Bend your ')+fingers_en[diff.finger]+'.')
            else:
                tips.append({'thumb-position':{'en':'Adjust your thumb position to match the reference.','ar':'عدّل موضع إبهامك مقارنةً بالمرجع.'},'spacing':{'en':'Bring your fingers closer together.','ar':'قرّب أصابعك من بعضها.'},'orientation':{'en':'Rotate your hand to match the reference.','ar':'عدّل دوران يدك ليتوافق مع المرجع.'}}[diff.kind][request.language])
        return tips

# Explicitly local and free. No credentials, SDK, network call or LLM is activated.
correction_adapter: StructuredCorrectionAdapter = RuleBasedCorrectionAdapter()


class CorrectionResponse(BaseModel):
    tips: list[str]
    source: Literal['rule-based', 'local-llm']
    fallback_reason: Literal['not-configured', 'no-differences', 'provider-unavailable', 'busy'] | None = None

class CorrectionService:
    """One bounded local request. The LLM selects only preapproved measured tips.

    No arbitrary URL/model or prompt is accepted from clients. No image fields exist.
    Invalid, verbose, unsupported or failed model replies fall back to local rules.
    """
    def __init__(self, provider='rules', url='http://127.0.0.1:11434', model='', timeout=3, transport=None):
        self.provider, self.url, self.model, self.timeout = provider, url, model, timeout
        self.transport = transport
        self._slot = asyncio.Semaphore(1)
        self.rules = RuleBasedCorrectionAdapter()

    async def correct(self, request: CorrectionRequest) -> CorrectionResponse:
        fallback = await self.rules.verbalize(request)
        if not fallback:
            return CorrectionResponse(tips=[], source='rule-based', fallback_reason='no-differences')
        if self.provider != 'ollama' or not self.model:
            return CorrectionResponse(tips=fallback, source='rule-based', fallback_reason='not-configured')
        try:
            await asyncio.wait_for(self._slot.acquire(), timeout=.02)
        except TimeoutError:
            return CorrectionResponse(tips=fallback, source='rule-based', fallback_reason='busy')
        try:
            # Only equivalent approved phrasing is admissible. The model cannot add anatomy or grading.
            choices = []
            for tip in fallback:
                alternative = ('Please ' + tip[0].lower() + tip[1:]) if request.language == 'en' else tip
                choices.append(list(dict.fromkeys([tip, alternative])))
            schema = {'type':'object', 'properties':{'tips':{'type':'array','minItems':len(choices),'maxItems':len(choices),'items':{'type':'string','enum':sum(choices,[])}}},'required':['tips'],'additionalProperties':False}
            payload = {'model':self.model,'stream':False,'format':schema,'options':{'temperature':0,'num_predict':160},'messages':[
                {'role':'system','content':'Select one allowed correction phrase for each measured difference, in order. Return only the JSON schema. Never judge correctness or invent a measurement.'},
                {'role':'user','content':json.dumps({'measurements':request.model_dump(), 'allowed_phrases_in_order':choices},ensure_ascii=False)}]}
            async with httpx.AsyncClient(timeout=self.timeout,trust_env=False,transport=self.transport) as client:
                # A loopback Ollama server can proxy cloud models: explicitly reject those.
                info=await client.post(self.url + '/api/show',json={'model':self.model})
                info.raise_for_status()
                metadata=info.json()
                if not isinstance(metadata,dict) or not isinstance(metadata.get('model_info'),dict):
                    raise ValueError('Invalid local model metadata')
                if metadata.get('remote_host') or metadata.get('remote_model') or 'cloud' in self.model.lower() or not metadata.get('model_info'):
                    raise ValueError('Only installed local model weights are permitted')
                response = await client.post(self.url + '/api/chat',json=payload)
                response.raise_for_status()
                if len(response.content)>16384:
                    raise ValueError('Oversized response')
                value=json.loads(response.json()['message']['content'])
                tips=value['tips']
                if set(value)!={'tips'} or not isinstance(tips,list) or len(tips)!=len(choices) or any(tip not in choices[i] for i,tip in enumerate(tips)):
                    raise ValueError('Unsupported correction')
                return CorrectionResponse(tips=tips,source='local-llm')
        except (httpx.HTTPError, ValueError, KeyError, TypeError, IndexError):
            return CorrectionResponse(tips=fallback,source='rule-based',fallback_reason='provider-unavailable')
        finally:
            self._slot.release()
