from rest_framework.views import exception_handler


def api_exception_handler(exc, context):
  """Return every error as {"error": "...", "details": {...}} so the UI can show one message."""
  response=exception_handler(exc,context)
  if response is None:
    return response
  data=response.data
  if isinstance(data,dict) and 'error' in data:
    return response
  if isinstance(data,dict) and 'detail' in data and len(data)==1:
    response.data={'error':str(data['detail']),'detail':str(data['detail'])}  # 'detail' kept for existing clients
    return response
  message=None
  if isinstance(data,dict):
    for field,errors in data.items():
      first=errors[0] if isinstance(errors,(list,tuple)) and errors else errors
      if isinstance(first,dict):
        first=next(iter(first.values()),'')
        first=first[0] if isinstance(first,(list,tuple)) and first else first
      label='' if field in ('non_field_errors','detail') else f"{field.replace('_',' ').capitalize()}: "
      message=f"{label}{first}"
      break
  elif isinstance(data,list) and data:
    message=str(data[0])
  response.data={'error':message or 'Invalid request.','details':data}
  return response
