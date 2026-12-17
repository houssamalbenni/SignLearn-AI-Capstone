"""HTTP image validation must survive third-party global Pillow wrappers."""
from io import BytesIO
import pytest
from PIL import Image
from backend.app.core.config import Settings
from backend.app.core.errors import AppError
from backend.app.modules.recognition.images import decode_image

def missing_optional_codec(*args, **kwargs):
    raise ModuleNotFoundError("No module named 'pi_heif'", name='pi_heif')

@pytest.mark.parametrize('content',[b'not an image',b'\xff\xd8\xffbroken',b'\x89PNG\r\n\x1a\nbroken'])
def test_corrupt_images_return_client_error_with_global_codec_wrapper(monkeypatch,content):
    monkeypatch.setattr(Image,'open',missing_optional_codec)
    with pytest.raises(AppError) as caught:decode_image(content,Settings(_env_file=None))
    assert caught.value.status==400 and caught.value.code=='invalid_image'

@pytest.mark.parametrize('format',['JPEG','PNG'])
def test_supported_images_decode_without_optional_codec_fallback(monkeypatch,format):
    stream=BytesIO();Image.new('RGB',(12,8),'teal').save(stream,format=format)
    monkeypatch.setattr(Image,'open',missing_optional_codec)
    assert decode_image(stream.getvalue(),Settings(_env_file=None)).shape==(8,12,3)
