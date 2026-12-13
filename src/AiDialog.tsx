import { useEffect, useRef, useState } from 'react'
import { Clipboard, Send, Sparkles } from 'lucide-react'
import { makePrompt, validateAnswer, validRequest } from './aiProtocol'
import { buildRequest, type Analysis, type Draft } from './insights'
import { Modal } from './Media'

const live = document.querySelector('meta[name="weekly-ai"]')?.getAttribute('content') === 'enabled'
type Props = {
  analysis: Analysis
  mode: 'summary' | 'question'
  close: () => void
  accept: (draft: Draft) => void
}

export function AiDialog({ analysis, mode, close, accept }: Props) {
  const [question,setQuestion] = useState('')
  const [manual,setManual] = useState(!live)
  const [answer,setAnswer] = useState('')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [copied,setCopied] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const promptRef = useRef<HTMLTextAreaElement>(null)
  const ask = mode === 'question'
  const title = ask ? '向历史周报提问' : '生成 AI 简报'
  const input = buildRequest(analysis, question)
  const prompt = makePrompt(input)
  const ready = !busy && (!ask || !!question.trim())
  const allowed = validRequest(input) && new Blob([JSON.stringify(input)]).size <= 256 * 1024

  useEffect(() => () => controller.current?.abort(), [])

  function stop() {
    controller.current?.abort()
    close()
  }

  function change(text: string) {
    setQuestion(text)
    setAnswer('')
    setError('')
    setCopied(false)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
      setError('')
    } catch {
      promptRef.current?.select()
      setError('已选中请求内容，请手动复制。')
    }
  }

  function receive(value: unknown) {
    try {
      accept({ answer:validateAnswer(value, input), question:input.question, reviewed:false })
    } catch (err) {
      setError(err instanceof Error ? err.message : '请检查模型返回的格式。')
    }
  }

  function paste() {
    try {
      receive(JSON.parse(answer.trim().replace(/^```(?:json)?\s*|\s*```$/gi, '')))
    } catch {
      setError('无法解析 JSON，请粘贴模型完整返回的 JSON 对象。')
    }
  }

  async function submit() {
    setBusy(true)
    setError('')
    const request = new AbortController()
    controller.current = request
    try {
      const response = await fetch('/api/insights', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(input),
        redirect:'error', signal:request.signal,
      })
      const body = await response.json()
      if (request.signal.aborted) return
      if (response.ok) receive(body)
      else setError(typeof body?.error === 'string' ? body.error : '生成失败，请重试。')
    } catch {
      if (!request.signal.aborted) setError('模型服务暂不可用，请检查服务配置或改用手动模式。')
    } finally {
      if (!request.signal.aborted) setBusy(false)
    }
  }

  return <Modal label={title} className="ai-dialog" close={stop}>
    <h2>{title}</h2>
    <p>{analysis.scope}</p>
    {ask && <>
      <textarea className="question-text" aria-label="提问内容" maxLength={1000} placeholder="例如，哪些问题连续出现？上次的申请有结果吗？"
        disabled={busy} value={question} onChange={e => change(e.target.value)} />
      <div className="suggestions">{['哪些问题反复出现？','哪些协调事项还缺少结果？','成本变化的原因是什么？'].map(q =>
        <button key={q} disabled={busy} onClick={() => change(q)}>{q}</button>)}</div>
    </>}
    {live && <div className="mode-picker">{[false,true].map(m => <button key={String(m)}
      aria-pressed={manual === m} disabled={busy} onClick={() => {setManual(m); change(question)}}>
      {m ? '手动模式' : '已配置的模型服务'}</button>)}</div>}
    <p className="privacy">{manual ? '请将分析请求交给公司允许使用的模型，再把回答粘贴回来。' :
      '点击发送后，所选范围的文字、图注、指标和问题将经本机服务交给配置的模型。'}
      不附图片文件。文字可能含内部信息，请先核对范围和内容。</p>
    {!allowed && <p role="alert">分析资料超过限制，请缩短时间范围。</p>}
    {manual ? <>
      <label className="ai-field">1　核对并复制分析请求
        <textarea readOnly ref={promptRef} value={prompt} /></label>
      <button className="outline" disabled={!ready || !allowed} onClick={copy}><Clipboard size={15}/>{copied ? '已复制' : '复制分析请求'}</button>
      <label className="ai-field">2　粘贴模型返回的 JSON
        <textarea value={answer} maxLength={65536} placeholder='{"items":[{"text":"…","refs":["S1"]}]}'
          onChange={e => {setAnswer(e.target.value); setError('')}} /></label>
      {!live && <details><summary>如何连接模型服务？</summary>
        <p>在服务器设置 AI_ENDPOINT 和 AI_MODEL，按需设置 AI_API_KEY。运行 npm run start:ai 并打开终端显示的本机地址。静态版不会发起模型请求。</p></details>}
    </> : <details><summary>检查待发送内容 · {input.sources.length} 条依据</summary>
      <textarea readOnly aria-label="待发送请求" value={prompt} /></details>}
    {error && <p role="alert">{error}</p>}
    <div className="dialog-actions">
      <button onClick={stop} className="outline">{busy ? '取消生成' : '取消'}</button>
      {manual ? <button className="primary" disabled={!ready || !answer.trim() || !allowed} onClick={paste}><Sparkles size={16}/>校验并预览</button> :
        <button className="primary" disabled={!ready || !allowed} onClick={submit}><Send size={16}/>{busy ? '正在分析…' : '确认发送并生成'}</button>}
    </div>
  </Modal>
}
