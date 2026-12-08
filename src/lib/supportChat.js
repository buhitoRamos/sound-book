function getAssistantReply(data) {
  if (typeof data === 'string') return data.trim()

  const reply =
    data?.reply ??
    data?.response ??
    data?.message ??
    data?.answer ??
    data?.choices?.[0]?.message?.content

  if (typeof reply === 'string') return reply.trim()
  if (typeof reply?.content === 'string') return reply.content.trim()
  return ''
}

export async function sendSupportMessage(messages, userEmail) {
  const supportChatUrl = import.meta.env.VITE_SUPPORT_CHAT_URL?.trim()
  const publicKey = import.meta.env.VITE_SUPPORT_CHAT_PUBLIC_KEY?.trim()

  if (!supportChatUrl) {
    throw new Error('El chatbot no está configurado. Contacta al administrador.')
  }
  if (!publicKey) {
    throw new Error('Al chatbot le falta la clave pública de soporte. Contacta al administrador.')
  }

  const headers = { 'Content-Type': 'application/json' }
  headers.apikey = publicKey
  headers.Authorization = `Bearer ${publicKey}`

  let response
  try {
    response = await fetch(supportChatUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        app: 'sound-book',
        messages,
        ...(userEmail ? { user_email: userEmail } : {}),
      }),
    })
  } catch {
    throw new Error('No se pudo conectar con el servicio de soporte. Revisa tu conexión e inténtalo nuevamente.')
  }

  let data
  try {
    data = await response.json()
  } catch {
    if (!response.ok) {
      throw new Error(`No se pudo obtener respuesta del soporte (HTTP ${response.status}).`)
    }
    throw new Error('El servicio de soporte devolvió una respuesta inválida.')
  }

  if (!response.ok) {
    throw new Error(`No se pudo obtener respuesta del soporte (HTTP ${response.status}).`)
  }

  const reply = getAssistantReply(data)
  if (!reply) {
    throw new Error('El servicio de soporte no devolvió una respuesta válida.')
  }

  return reply
}

async function postPaymentAction({ action, userEmail, file }) {
  const supportChatUrl = import.meta.env.VITE_SUPPORT_CHAT_URL?.trim()
  const publicKey = import.meta.env.VITE_SUPPORT_CHAT_PUBLIC_KEY?.trim()
  if (!supportChatUrl) {
    throw new Error('El chatbot no está configurado. Contacta al administrador.')
  }
  if (!publicKey) {
    throw new Error('Al chatbot le falta la clave pública de soporte. Contacta al administrador.')
  }

  const headers = {
    apikey: publicKey,
    Authorization: `Bearer ${publicKey}`,
  }
  let body
  if (file) {
    body = new FormData()
    body.set('action', action)
    body.set('app', 'sound-book')
    if (userEmail) body.set('user_email', userEmail)
    body.set('file', file)
  } else {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify({ action, app: 'sound-book', ...(userEmail ? { user_email: userEmail } : {}) })
  }

  let response
  try {
    response = await fetch(supportChatUrl, { method: 'POST', headers, body })
  } catch {
    throw new Error('No se pudo conectar con el servicio de soporte.')
  }

  let data
  try {
    data = await response.json()
  } catch {
    throw new Error(`El servicio de soporte devolvió una respuesta inválida (HTTP ${response.status}).`)
  }
  if (!response.ok || data.error) {
    throw new Error(data.error || `Error del servicio de soporte (HTTP ${response.status}).`)
  }
  return data
}

export function fetchMembershipStatus(userEmail) {
  return postPaymentAction({ action: 'membership_status', userEmail })
}

export function pollAdminMessages(userEmail) {
  return postPaymentAction({ action: 'poll_admin', userEmail })
}

export function uploadPaymentReceipt(userEmail, file) {
  return postPaymentAction({ action: 'payment_receipt', userEmail: (userEmail || '').trim(), file })
}

export async function checkAccountStatus(userEmail) {
  const supportChatUrl = import.meta.env.VITE_SUPPORT_CHAT_URL?.trim()
  const publicKey = import.meta.env.VITE_SUPPORT_CHAT_PUBLIC_KEY?.trim()
  if (!supportChatUrl || !publicKey) return { suspended: false }

  const headers = { 'Content-Type': 'application/json' }
  headers.apikey = publicKey
  headers.Authorization = `Bearer ${publicKey}`

  let response
  try {
    response = await fetch(supportChatUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        app: 'sound-book',
        action: 'account_status',
        user_email: userEmail,
      }),
    })
  } catch {
    return { suspended: false }
  }
  try {
    return await response.json()
  } catch {
    return { suspended: false }
  }
}
