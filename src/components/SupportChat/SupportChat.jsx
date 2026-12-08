import React, { useEffect, useRef, useState } from 'react'
import { sendSupportMessage, uploadPaymentReceipt, checkAccountStatus, pollAdminMessages } from '../../lib/supportChat'
import './SupportChat.css'

const SUSPENDED_NOTICE =
  '⚠️ Tu cuenta está suspendida por falta de pago.\n\nPara reactivarla:\n1️⃣ Transferí el importe de tu plan al alias martin.g.lopez\n2️⃣ Adjuntá el comprobante acá mismo con el botón 📎\n\nEn cuanto lo verifique el administrador te reactivamos la cuenta. ¡Gracias! 🦉'

const REACTIVATED_NOTICE =
  '🎉 ¡Buenas noticias! Tu cuenta fue reactivada y ya está funcionando normalmente.\n\nSi tenés cualquier consulta o necesitás algo, escribinos acá. ¡Gracias por tu paciencia! 🦉'

export default function SupportChat({ user, open, onOpen, onClose }) {
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)
  const fileInputRef = useRef(null)
  const messagesRef = useRef(null)
  const userEmail = user?.user || user?.email

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  // Respuestas del admin (Martín responde por Telegram → llegan acá)
  useEffect(() => {
    let cancelled = false
    const poll = async () => {
      if (!open || !userEmail) return
      try {
        const data = await pollAdminMessages(userEmail)
        if (cancelled || !Array.isArray(data?.messages) || data.messages.length === 0) return
        setMessages((current) => {
          const next = [...current]
          for (const m of data.messages) {
            if (next.some((x) => x.adminReply === m.id)) continue
            next.push({ role: 'assistant', content: `👤 ${m.message}`, adminReply: m.id })
          }
          return next
        })
      } catch {
        /* polling silencioso */
      }
    }
    poll()
    const timer = setInterval(poll, 15000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [open, userEmail])

  // Cuenta suspendida: abrir el chat solo y mostrar el aviso fijo de pago.
  // Cuenta reactivada hace meno de 24h: banner de bienvenida con la buena noticia.
  useEffect(() => {
    let cancelled = false
    const check = async () => {
      try {
        if (!userEmail) return
        const st = await checkAccountStatus(userEmail)
        if (cancelled) return
        if (st?.suspended === true) {
          if (onOpen) onOpen()
          setMessages((current) => {
            if (current.some((m) => m.suspendedNotice)) return current
            return [...current, { role: 'assistant', content: SUSPENDED_NOTICE, suspendedNotice: true }]
          })
        } else if (st?.reactivated_at) {
          const ts = new Date(st.reactivated_at).getTime()
          if (!Number.isNaN(ts) && Date.now() - ts < 24 * 60 * 60 * 1000) {
            setMessages((current) => {
              if (current.some((m) => m.reactivatedNotice)) return current
              return [...current, { role: 'assistant', content: REACTIVATED_NOTICE, reactivatedNotice: true }]
            })
          }
        }
      } catch {
        /* sin conexión: no bloquear el chat */
      }
    }
    check()
    return () => {
      cancelled = true
    }
  }, [userEmail])

  useEffect(() => {
    if (messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight
    }
  }, [messages, sending])

  async function handleSubmit(event) {
    event.preventDefault()
    const content = draft.trim()
    if (!content || sending) return

    const updatedMessages = [...messages, { role: 'user', content }]
    setMessages(updatedMessages)
    setDraft('')
    setError('')
    setSending(true)

    try {
      const reply = await sendSupportMessage(updatedMessages.slice(-12), userEmail)
      setMessages([...updatedMessages, { role: 'assistant', content: reply }])
    } catch (requestError) {
      setMessages(messages)
      setDraft(content)
      setError(requestError.message || 'No se pudo enviar el mensaje. Inténtalo nuevamente.')
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  async function handleReceiptChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || sending) return
    const email = (userEmail || '').trim()

    setError('')
    setSending(true)
    try {
      await uploadPaymentReceipt(email, file)
      setMessages((current) => [
        ...current,
        { role: 'user', content: `📎 Comprobante adjunto: ${file.name}` },
        {
          role: 'assistant',
          content:
            'Recibí el comprobante y se lo envié al administrador para que lo revise. El pago todavía no está confirmado.',
        },
      ])
    } catch (requestError) {
      setError(requestError.message || 'No se pudo enviar el comprobante. Inténtalo nuevamente.')
    } finally {
      setSending(false)
    }
  }

  function handleClear() {
    setMessages([])
    setDraft('')
    setError('')
  }

  return (
    <div className="support-chat">
      {!open && (
        <button
          type="button"
          className="support-chat-trigger"
          aria-label="Abrir chat de soporte"
          onClick={onOpen}
        >
          <span aria-hidden="true">💬</span>
          <span className="support-chat-trigger-label">Buhobot</span>
        </button>
      )}

      {open && (
        <section className="support-chat-panel" role="dialog" aria-label="Chat de soporte Buhobot">
          <header className="support-chat-header">
            <div>
              <strong>Buhobot</strong>
              <span>Asistente de Sound-Book</span>
            </div>
            <button
              type="button"
              className="support-chat-clear"
              onClick={handleClear}
              disabled={sending || (!messages.length && !draft && !error)}
            >
              Borrar charla
            </button>
            <button type="button" aria-label="Cerrar chat" onClick={onClose}>×</button>
          </header>

          <div className="support-chat-messages" role="log" aria-live="polite" ref={messagesRef}>
            <p className="support-chat-welcome">
              Hola, soy Buhobot. ¿En qué puedo ayudarte con Sound-Book?
            </p>
            {messages.map((message, index) => (
              <p
                className={`support-chat-message ${message.role}`}
                key={`${message.role}-${index}`}
              >
                {message.content}
              </p>
            ))}
            {sending && <p className="support-chat-status">Buhobot está escribiendo…</p>}
          </div>

          {error && <p className="support-chat-error" role="alert">{error}</p>}

          <form className="support-chat-form" onSubmit={handleSubmit}>
            <label className="support-chat-sr-only" htmlFor="support-chat-input">
              Escribe tu mensaje
            </label>
            <input
              ref={fileInputRef}
              className="support-chat-file-input"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              onChange={handleReceiptChange}
              aria-label="Adjuntar comprobante"
            />
            <button
              type="button"
              className="support-chat-attach"
              onClick={() => fileInputRef.current?.click()}
              disabled={sending}
              title="Adjuntar comprobante PDF, JPG o PNG"
              aria-label="Adjuntar comprobante"
            >
              📎
            </button>
            <input
              id="support-chat-input"
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Escribe tu consulta…"
              disabled={sending}
            />
            <button type="submit" disabled={sending || !draft.trim()}>
              {sending ? 'Enviando…' : 'Enviar'}
            </button>
          </form>
        </section>
      )}
    </div>
  )
}
