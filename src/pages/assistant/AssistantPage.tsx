import { useEffect, useRef, useState } from 'react'
import { Bot, Check, MessageSquarePlus, Send, Trash2, X } from 'lucide-react'
import { Button, Card, ErrorState, PageHeader, SectionSpinner, Spinner } from '@/components/ui'
import { errorMessage } from '@/components/nutrition/totals'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { cn } from '@/lib/cn'
import { applyProposedAction, deleteConversation, dismissProposedAction, listConversations, listMessages, MAX_MESSAGE_LENGTH, sendMessage } from '@/services/assistant'
import type { AiMessageRow } from '@/types/domain'

const SUGGESTIONS = ['O que posso comer no jantar para bater minha proteína?', 'Troque meu almoço de hoje por algo mais rápido', 'Como está meu dia até agora?', 'Dicas para beber mais água']

export default function AssistantPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const userId = profile?.id ?? ''
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<AiMessageRow[]>([])
  const [loadingMsgs, setLoadingMsgs] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [actionBusy, setActionBusy] = useState<string | null>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const conversations = useAsync(() => listConversations(userId), [userId])

  useEffect(() => {
    bottom.current?.scrollIntoView?.({ behavior: 'smooth' })
  }, [messages, sending])

  const open = async (id: string | null) => {
    setConversationId(id)
    setMessages([])
    if (!id) return
    setLoadingMsgs(true)
    try {
      setMessages(await listMessages(id))
    } catch (err) {
      toast.error('Não foi possível abrir a conversa', errorMessage(err))
    } finally {
      setLoadingMsgs(false)
    }
  }

  const send = async (content: string) => {
    const msg = content.trim()
    if (!msg || msg.length > MAX_MESSAGE_LENGTH || sending) return
    setSending(true)
    const optimistic: AiMessageRow = { id: `tmp-${Date.now()}`, conversation_id: conversationId ?? '', role: 'user', content: msg, proposed_action: null, action_status: null, created_at: new Date().toISOString() }
    setMessages((m) => [...m, optimistic])
    setText('')
    try {
      const res = await sendMessage(msg, conversationId ?? undefined)
      setMessages((m) => [...m, res.message])
      if (!conversationId) {
        setConversationId(res.conversation_id)
        void conversations.reload()
      }
    } catch (err) {
      setMessages((m) => m.filter((x) => x.id !== optimistic.id))
      setText(msg)
      toast.error('Não foi possível enviar', errorMessage(err))
    } finally {
      setSending(false)
    }
  }

  const resolveAction = async (m: AiMessageRow, apply: boolean) => {
    setActionBusy(m.id)
    try {
      if (apply) await applyProposedAction(m.id)
      else await dismissProposedAction(m.id)
      setMessages((list) => list.map((x) => (x.id === m.id ? { ...x, action_status: apply ? 'applied' : 'dismissed' } : x)))
      toast.success(apply ? 'Alteração aplicada' : 'Sugestão descartada')
    } catch (err) {
      toast.error('Não foi possível concluir', errorMessage(err))
    } finally {
      setActionBusy(null)
    }
  }

  if (conversations.loading && !conversations.data) return <SectionSpinner />
  if (conversations.error) return <ErrorState onRetry={conversations.reload} />

  return (
    <div className="space-y-4">
      <PageHeader title="Assistente KYVOR" description="Tire dúvidas sobre alimentação, treino e rotina com base nos seus dados." />
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <Card className="h-fit p-3">
          <Button variant="secondary" size="sm" className="mb-2 w-full" leftIcon={<MessageSquarePlus size={16} />} onClick={() => open(null)}>
            Nova conversa
          </Button>
          <ul className="max-h-60 space-y-1 overflow-y-auto lg:max-h-[60vh]">
            {(conversations.data ?? []).map((c) => (
              <li key={c.id} className="group flex items-center gap-1">
                <button type="button" onClick={() => open(c.id)} className={cn('flex-1 truncate rounded-lg px-2 py-2 text-left text-sm', c.id === conversationId ? 'bg-surface-2 text-white' : 'text-ash hover:text-white')}>
                  {c.title}
                </button>
                <button
                  type="button"
                  aria-label={`Excluir conversa ${c.title}`}
                  className="rounded p-1 text-ash hover:text-danger"
                  onClick={async () => {
                    try {
                      await deleteConversation(c.id)
                      if (c.id === conversationId) await open(null)
                      await conversations.reload()
                    } catch (err) {
                      toast.error('Não foi possível excluir', errorMessage(err))
                    }
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="flex min-h-[60vh] flex-col p-0">
          <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {loadingMsgs ? (
              <SectionSpinner />
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 py-10 text-center">
                <Bot className="text-lime" size={36} />
                <p className="max-w-sm text-sm text-ash">Pergunte sobre suas refeições, treino ou hidratação. Quando fizer sentido, o assistente propõe uma alteração, e ela só acontece se você confirmar.</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-line px-3 py-1.5 text-xs text-ash hover:border-lime/60 hover:text-white">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                  <div className={cn('max-w-[85%] rounded-2xl px-4 py-3 text-sm', m.role === 'user' ? 'bg-lime text-graphite' : 'bg-surface-2 text-white')}>
                    <p className="whitespace-pre-line">{m.content}</p>
                    {m.proposed_action && (
                      <div className="mt-3 rounded-xl border border-lime/40 bg-forest/30 p-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-lime">Alteração sugerida</p>
                        <p className="mt-1">{m.proposed_action.summary}</p>
                        {m.action_status === 'pending' ? (
                          <div className="mt-2 flex gap-2">
                            <Button size="sm" leftIcon={<Check size={14} />} loading={actionBusy === m.id} onClick={() => resolveAction(m, true)}>
                              Confirmar
                            </Button>
                            <Button size="sm" variant="ghost" leftIcon={<X size={14} />} disabled={actionBusy === m.id} onClick={() => resolveAction(m, false)}>
                              Descartar
                            </Button>
                          </div>
                        ) : (
                          <p className="mt-2 text-xs text-ash">{m.action_status === 'applied' ? 'Aplicada' : 'Descartada'}</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="flex items-center gap-2 text-sm text-ash">
                <Spinner size="sm" /> Pensando…
              </div>
            )}
            <div ref={bottom} />
          </div>
          <form
            className="border-t border-line p-3"
            onSubmit={(e) => {
              e.preventDefault()
              void send(text)
            }}
          >
            <div className="flex items-end gap-2">
              <textarea
                aria-label="Mensagem"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void send(text)
                  }
                }}
                rows={2}
                maxLength={MAX_MESSAGE_LENGTH}
                placeholder="Escreva sua pergunta…"
                className="min-h-11 flex-1 resize-none rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-white placeholder:text-ash"
              />
              <Button type="submit" size="icon" aria-label="Enviar" disabled={!text.trim() || sending}>
                <Send size={16} />
              </Button>
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-ash">
              <span>O assistente não substitui nutricionista, médico ou educador físico.</span>
              <span>
                {text.length}/{MAX_MESSAGE_LENGTH}
              </span>
            </div>
          </form>
        </Card>
      </div>
    </div>
  )
}
