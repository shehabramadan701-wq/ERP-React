// Every request error reaching a component has the same shape, whether it came
// from Laravel or from the mock layer:
//
//   { status: 422, message: 'The given data was invalid.', errors: { email: ['…'] } }
//
// `errors` mirrors Laravel's validation bag so forms can show messages per field.

const MESSAGES = {
  FETCH_ERROR: 'تعذّر الوصول إلى الخادم. تحقق من الاتصال ثم أعد المحاولة.',
  PARSING_ERROR: 'وصل رد غير متوقع من الخادم.',
  TIMEOUT_ERROR: 'استغرق الخادم وقتًا أطول من المعتاد. أعد المحاولة.',
  401: 'انتهت الجلسة. سجّل الدخول مرة أخرى.',
  403: 'ليست لديك صلاحية لتنفيذ هذا الإجراء.',
  404: 'العنصر غير موجود أو تم حذفه.',
  419: 'انتهت صلاحية الصفحة. حدّث الصفحة ثم أعد المحاولة.',
  422: 'راجع الحقول المحددة.',
  429: 'طلبات كثيرة في وقت قصير. انتظر دقيقة ثم أعد المحاولة.',
  500: 'حدث خطأ في الخادم. أعد المحاولة بعد قليل.',
}

export function normalizeError(error) {
  const status = error?.status
  const data = error?.data ?? {}
  return {
    status,
    message: (typeof data === 'object' && data.message) || MESSAGES[status] || MESSAGES[500],
    errors: (typeof data === 'object' && data.errors) || {},
  }
}

// First message for a field, or undefined.
export function fieldError(error, field) {
  return error?.errors?.[field]?.[0]
}
