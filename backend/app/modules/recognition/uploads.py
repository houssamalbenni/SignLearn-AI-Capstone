"""Bounded, memory-only multipart parser. Never invokes UploadFile/tempfile spooling."""
import asyncio
from python_multipart import MultipartParser
from python_multipart.multipart import parse_options_header
from ...core.errors import AppError


async def read_upload(request, settings):
    limit = settings.max_upload_bytes + 65536
    declared = request.headers.get('content-length')
    if declared is not None:
        try:
            if int(declared) < 0:
                raise ValueError()
            if int(declared) > limit:
                raise AppError(413, 'upload_too_large', 'Upload exceeds configured limits.')
        except ValueError:
            raise AppError(400, 'invalid_request', 'Invalid request length.') from None
    content_type, options = parse_options_header(request.headers.get('content-type',''))
    boundary = options.get(b'boundary')
    if content_type != b'multipart/form-data' or not boundary or len(boundary)>200:
        raise AppError(415, 'unsupported_media_type', 'Use multipart/form-data with a file field.')
    raw = bytearray()
    async with asyncio.timeout(settings.upload_timeout):
        async for chunk in request.stream():
            if len(raw)+len(chunk)>limit:
                raise AppError(413, 'upload_too_large', 'Upload exceeds configured limits.')
            raw.extend(chunk)
    fields, current = {}, {}
    ended = False
    parts = 0
    def begin():
        nonlocal parts
        parts += 1
        if parts > 6:
            raise AppError(422, 'invalid_fields', 'Too many multipart fields.')
        current.clear()
        current.update(header=bytearray(), value=bytearray(), headers={}, data=bytearray())
    def header_field(data,start,end):
        current['header'].extend(data[start:end])
    def header_value(data,start,end):
        current['value'].extend(data[start:end])
    def header_end():
        current['headers'][bytes(current['header']).lower()] = bytes(current['value'])
        current['header'].clear()
        current['value'].clear()
    def headers_end():
        _, opts = parse_options_header(current['headers'].get(b'content-disposition',b''))
        current['name'] = opts.get(b'name',b'').decode('utf-8')
    def data(data,start,end):
        cap = settings.max_upload_bytes if current.get('name')=='file' else 256
        if len(current['data'])+end-start>cap:
            raise AppError(413, 'upload_too_large', 'Upload exceeds configured limits.')
        current['data'].extend(data[start:end])
    def part_end():
        name = current['name']
        if name not in ('file','language','modelId','frameId','imageSize','purpose') or name in fields:
            raise AppError(422, 'invalid_fields', 'Unknown or duplicate multipart field.')
        fields[name] = bytes(current['data'])
    def end():
        nonlocal ended
        ended = True
    try:
        parser=MultipartParser(boundary, {'on_part_begin':begin,'on_header_field':header_field,
            'on_header_value':header_value,'on_header_end':header_end,'on_headers_finished':headers_end,
            'on_part_data':data,'on_part_end':part_end,'on_end':end})
        parser.write(raw)
        parser.finalize()
        if not ended:
            raise ValueError('Incomplete multipart body')
        if 'file' not in fields or not fields['file']:
            raise AppError(422, 'missing_file', 'A non-empty file field is required.')
        metadata = {k:v.decode('utf-8') for k,v in fields.items() if k!='file'}
        return fields['file'], metadata
    except AppError:
        raise
    except Exception:
        raise AppError(400,'invalid_multipart','Malformed multipart upload.') from None
