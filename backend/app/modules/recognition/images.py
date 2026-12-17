from io import BytesIO
import warnings
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError, JpegImagePlugin, PngImagePlugin
from ...core.errors import AppError


def decode_image(content, settings):
    # Do not probe every optional Pillow codec for untrusted, arbitrary bytes.
    # Header checks select a decoder; Pillow still verifies the complete image.
    jpeg = content.startswith(b'\xff\xd8\xff')
    png = content.startswith(b'\x89PNG\r\n\x1a\n')
    if not (jpeg or png):
        if content.startswith((b'GIF87a', b'GIF89a', b'BM', b'II*\x00', b'MM\x00*')) or (content.startswith(b'RIFF') and content[8:12] == b'WEBP'):
            raise AppError(415, 'unsupported_format', 'Only JPEG and PNG images are supported.')
        raise AppError(400, 'invalid_image', 'The image is invalid or corrupted.')
    # Ultralytics globally wraps Image.open with an optional HEIF fallback.
    # Explicit supported-format factories keep HTTP validation independent of
    # that fallback and avoid optional dependency installation on invalid input.
    opener = JpegImagePlugin.JpegImageFile if jpeg else PngImagePlugin.PngImageFile
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error', Image.DecompressionBombWarning)
            with opener(BytesIO(content)) as image:
                if image.format not in ('JPEG','PNG'):
                    raise AppError(415, 'unsupported_format', 'Only JPEG and PNG images are supported.')
                w, h = image.size
                if w > settings.max_width or h > settings.max_height or w*h > settings.max_pixels:
                    raise AppError(422, 'image_dimensions', 'Image dimensions exceed configured limits.')
                if getattr(image, 'n_frames', 1) != 1:
                    raise AppError(415, 'unsupported_format', 'Animated images are not supported.')
                image.verify()
            with opener(BytesIO(content)) as image:
                rgb = ImageOps.exif_transpose(image).convert('RGB')
                w, h = rgb.size
                if w > settings.max_width or h > settings.max_height or w*h > settings.max_pixels:
                    raise AppError(422, 'image_dimensions', 'Image dimensions exceed configured limits.')
                return np.array(rgb)
    except AppError:
        raise
    except (Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise AppError(422, 'image_dimensions', 'Image dimensions exceed configured limits.') from None
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError):
        raise AppError(400, 'invalid_image', 'The image is invalid or corrupted.') from None
