import asyncio,json
import httpx,pytest
from pydantic import ValidationError
from backend.app.modules.corrections.provider import CorrectionRequest,CorrectionService
from backend.app.core.config import Settings

def request(language='en'):
    return CorrectionRequest(target_id='letter.english.c',language=language,differences=[{'kind':'extend','finger':'index','measured':.2,'reference':.9}])

def test_default_rules_and_no_measurements():
    result=asyncio.run(CorrectionService().correct(request()))
    assert result.source=='rule-based' and result.fallback_reason=='not-configured'
    assert asyncio.run(CorrectionService().correct(request().model_copy(update={'differences':[]}))).tips==[]

@pytest.mark.parametrize('language',['en','ar'])
def test_optional_ollama_structured_contract_with_mock_transport(language):
    def respond(req):
        if req.url.path.endswith('/show'):return httpx.Response(200,json={'model_info':{'general.architecture':'mock-local'}})
        data=json.loads(req.content);content=json.loads(data['messages'][1]['content'])
        assert set(content['measurements'])=={'target_id','language','differences'}
        assert not data['stream'] and data['format']['additionalProperties'] is False
        return httpx.Response(200,json={'message':{'content':json.dumps({'tips':[content['allowed_phrases_in_order'][0][-1]]})}})
    result=asyncio.run(CorrectionService('ollama',model='local-test-only',transport=httpx.MockTransport(respond)).correct(request(language)))
    assert result.source=='local-llm' and len(result.tips)==1

@pytest.mark.parametrize('reply',[{'tips':['Your sign is correct.']},{'tips':['Adjust your thumb.']},{'tips':[]},{'tips':['Straighten your index finger.'],'grade':True}])
def test_hallucinated_unmeasured_or_grading_output_falls_back(reply):
    result=asyncio.run(CorrectionService('ollama',model='mock',transport=httpx.MockTransport(lambda req:httpx.Response(200,json={'model_info':{'architecture':'mock-local'}}) if req.url.path.endswith('/show') else httpx.Response(200,json={'message':{'content':json.dumps(reply)}}))).correct(request()))
    assert result.source=='rule-based' and result.fallback_reason=='provider-unavailable'

def test_provider_timeout_falls_back():
    def fail(req):raise httpx.ReadTimeout('private provider detail')
    result=asyncio.run(CorrectionService('ollama',model='mock',transport=httpx.MockTransport(fail)).correct(request()))
    assert result.source=='rule-based'

@pytest.mark.parametrize('url',['https://example.com','http://localhost.evil.test','http://user:pass@localhost:11434','http://127.0.0.1:11434?secret=x','http://127.0.0.1/api','http://localhost:notaport','http://localhost:99999'])
def test_cloud_and_arbitrary_provider_urls_rejected(url):
    with pytest.raises(ValidationError):Settings(correction_ollama_url=url)

def test_correction_route_structured_only_and_body_limit():
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from backend.app.modules.corrections.api import router
    from backend.app.core.errors import AppError
    from fastapi.responses import JSONResponse
    app=FastAPI();app.state.corrections=CorrectionService();app.include_router(router)
    @app.exception_handler(AppError)
    async def error(_,e):return JSONResponse({'code':e.code},status_code=e.status)
    with TestClient(app) as client:
        assert client.post('/api/v1/corrections',json=request().model_dump()).json()['source']=='rule-based'
        assert client.post('/api/v1/corrections',json={**request().model_dump(),'image':'forbidden'}).status_code==422
        assert client.post('/api/v1/corrections',content=b'x'*4097).status_code==413


def test_local_ollama_cloud_proxy_is_rejected_before_chat():
    seen=[]
    def respond(req):
        seen.append(req.url.path)
        return httpx.Response(200,json={'model_info':{'architecture':'mock'},'remote_host':'https://ollama.com','remote_model':'private-cloud'})
    result=asyncio.run(CorrectionService('ollama',model='mock',transport=httpx.MockTransport(respond)).correct(request()))
    assert result.source=='rule-based' and seen==['/api/show']

def test_bounded_provider_concurrency_and_cancellation_cleanup():
    async def run():
        entered=asyncio.Event();release=asyncio.Event()
        async def respond(req):
            if req.url.path.endswith('/show'):return httpx.Response(200,json={'model_info':{'architecture':'mock-local'}})
            entered.set();await release.wait()
            return httpx.Response(200,json={'message':{'content':json.dumps({'tips':['Straighten your index finger.']})}})
        service=CorrectionService('ollama',model='mock',transport=httpx.MockTransport(respond))
        first=asyncio.create_task(service.correct(request()));await entered.wait()
        second=await service.correct(request());assert second.fallback_reason=='busy'
        first.cancel()
        with pytest.raises(asyncio.CancelledError):await first
        release.set();third=await service.correct(request());assert third.source=='local-llm'
    asyncio.run(run())


@pytest.mark.parametrize('metadata',[[],{'model_info':'invalid'},{}])
def test_invalid_local_model_metadata_falls_back_without_chat(metadata):
    seen=[]
    def respond(req):
        seen.append(req.url.path)
        return httpx.Response(200,json=metadata)
    result=asyncio.run(CorrectionService('ollama',model='mock',transport=httpx.MockTransport(respond)).correct(request()))
    assert result.source=='rule-based' and result.fallback_reason=='provider-unavailable'
    assert seen==['/api/show']
