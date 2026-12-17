import asyncio
import pytest
from pydantic import ValidationError
from backend.app.modules.corrections.provider import CorrectionRequest, RuleBasedCorrectionAdapter

def test_real_local_rule_based_bilingual_corrections():
    provider=RuleBasedCorrectionAdapter()
    for lang in ['ar','en']:
        request=CorrectionRequest(target_id='letter.english.c',language=lang,differences=[{'kind':'extend','finger':'index','measured':.2,'reference':.9}])
        tips=asyncio.run(provider.verbalize(request))
        assert len(tips)==1
        assert ('index' in tips[0]) if lang=='en' else ('سبّابتك' in tips[0])

def test_no_measurement_means_no_correction():
    r=CorrectionRequest(target_id='letter.arabic.alif',language='ar',differences=[])
    assert asyncio.run(RuleBasedCorrectionAdapter().verbalize(r))==[]

@pytest.mark.parametrize('extra',[{'image':'not allowed'},{'video':'not allowed'},{'person_name':'not allowed'},{'confidence':.99}])
def test_optional_provider_boundary_rejects_images_personal_data_and_grading(extra):
    with pytest.raises(ValidationError):
        CorrectionRequest(target_id='letter.english.c',language='en',differences=[],**extra)
