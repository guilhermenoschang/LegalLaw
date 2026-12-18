// ─── Constituição ──────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { askAI, askAIJSON } from '@/lib/ai'
import { searchLegalArticles } from '@/lib/legalSearch'
import { getAppStateSnapshot, hydrateAppState, useLegalSourceStore, useUIStore } from '@/store'
import { useFormationStore } from '@/store/formation'
import { safeSource } from '@/lib/formation'

const CF_DATA = {
  'art. 5': { title: 'Título II — Direitos e Garantias Fundamentais', ch: 'Capítulo I', arts: [
    { n: 'Art. 5°, caput', t: 'Todos são iguais perante a lei, sem distinção de qualquer natureza, garantindo-se a inviolabilidade do direito à vida, à liberdade, à igualdade, à segurança e à propriedade.' },
    { n: 'Art. 5°, I',    t: 'homens e mulheres são iguais em direitos e obrigações, nos termos desta Constituição;' },
    { n: 'Art. 5°, II',   t: 'ninguém será obrigado a fazer ou deixar de fazer alguma coisa senão em virtude de lei;' },
    { n: 'Art. 5°, III',  t: 'ninguém será submetido a tortura nem a tratamento desumano ou degradante;' },
    { n: 'Art. 5°, IV',   t: 'é livre a manifestação do pensamento, sendo vedado o anonimato;' },
    { n: 'Art. 5°, LIV',  t: 'ninguém será privado da liberdade ou de seus bens sem o devido processo legal;' },
    { n: 'Art. 5°, LV',   t: 'aos litigantes são assegurados o contraditório e a ampla defesa, com os meios e recursos a ela inerentes;' },
  ]},
  'art. 37': { title: 'Título III — Da Organização do Estado', ch: 'Cap. VII — Administração Pública', arts: [
    { n: 'Art. 37, caput', t: 'A administração pública obedecerá aos princípios de legalidade, impessoalidade, moralidade, publicidade e eficiência.' },
    { n: 'Art. 37, I',   t: 'os cargos, empregos e funções públicas são acessíveis aos brasileiros que preencham os requisitos estabelecidos em lei;' },
    { n: 'Art. 37, II',  t: 'a investidura em cargo ou emprego público depende de aprovação prévia em concurso público de provas ou de provas e títulos;' },
  ]},
  'art. 93': { title: 'Título IV — Da Organização dos Poderes', ch: 'Seção I — Do Poder Judiciário', arts: [
    { n: 'Art. 93, caput', t: 'Lei complementar, de iniciativa do STF, disporá sobre o Estatuto da Magistratura.' },
    { n: 'Art. 93, IX',    t: 'todos os julgamentos dos órgãos do Poder Judiciário serão públicos e fundamentadas todas as decisões, sob pena de nulidade;' },
  ]},
  'art. 170': { title: 'Título VII — Da Ordem Econômica e Financeira', ch: 'Capítulo I', arts: [
    { n: 'Art. 170, caput', t: 'A ordem econômica, fundada na valorização do trabalho humano e na livre iniciativa, tem por fim assegurar a todos existência digna.' },
    { n: 'Art. 170, IV', t: 'livre concorrência;' },
    { n: 'Art. 170, V',  t: 'defesa do consumidor;' },
  ]},
  'art. 196': { title: 'Título VIII — Da Ordem Social', ch: 'Seção II — Da Saúde', arts: [
    { n: 'Art. 196', t: 'A saúde é direito de todos e dever do Estado, garantido mediante políticas sociais e econômicas.' },
    { n: 'Art. 197', t: 'São de relevância pública as ações e serviços de saúde, cabendo ao Poder Público dispor sobre sua regulamentação.' },
  ]},
}

function LegalNotice({ children }) {
  return (
    <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 dark:bg-amber-900/20 dark:text-amber-100 dark:border-amber-800 p-3 text-xs leading-relaxed">
      {children}
    </div>
  )
}

export function Constituicao() {
  const { articleStudy, studyArticle } = useFormationStore()
  const [page, setPage] = useState(0)
  const { constitution, notes, favorites, updateSource, setNote, toggleFavorite } = useLegalSourceStore()
  const { setPanel } = useUIStore()
  const [query, setQuery]   = useState('')
  const [result, setResult] = useState(null)
  const [aiExpl, setAiExpl] = useState(null)
  const [loadingId, setLoadingId] = useState(null)
  const [savedArticleId, setSavedArticleId] = useState(null)
  const [updating, setUpdating] = useState(false)
  const [refreshMessage, setRefreshMessage] = useState('')

  const data = constitution?.articles?.length ? constitution.articles : Object.values(CF_DATA).flatMap((group) => group.arts)
  const selected = result || { title: constitution ? 'Constituição Federal' : 'Trechos resumidos para estudo — consulte a fonte oficial', ch: constitution ? `${constitution.articleCount} dispositivos importados` : 'Seleção parcial', arts: data }
  const visibleArticles = selected.arts.slice(page * 12, (page + 1) * 12)

  useEffect(() => {
    if (!constitution) refresh()
  }, [])

  const search = (q) => {
    setPage(0)
    const term = String(q || query).trim()
    if (!term) { setResult(null); return }

    if (constitution?.articles?.length) {
      const found = searchLegalArticles(constitution.articles, term)
      if (found.length) {
        setResult({ title: 'Resultado da busca', ch: `${found.length} dispositivo(s)`, arts: found })
        setAiExpl(null)
        return
      }

      setResult({ title: 'Resultado da busca', ch: '0 artigos', arts: [] })
      setAiExpl(null)
      return
    }

    const found = searchLegalArticles(Object.values(CF_DATA).flatMap((group) => group.arts), term)
    if (found.length) {
      setResult({ title: 'Resultado da busca', ch: `${found.length} artigo(s)`, arts: found })
      setAiExpl(null)
      return
    }

    const raw = term.toLowerCase().replace(/\s/g, '')
    const key = Object.keys(CF_DATA).find((k) => raw.includes(k.replace(/[\s.]/g, '')))
    if (key) { setResult(CF_DATA[key]); setAiExpl(null) }
    else setResult({ title: 'Resultado da busca', ch: '0 artigos', arts: [] })
  }

  const refresh = async () => {
    setUpdating(true)
    setRefreshMessage('')
    try {
      const updated = await updateSource('constitution')
      setPage(0)
      setResult({
        title: updated.stale ? 'Constituição Federal - versão local' : 'Constituição Federal atualizada',
        ch: `${updated.articleCount} artigos importados`,
        arts: updated.articles,
      })
      setRefreshMessage(updated.stale
        ? 'As fontes oficiais não responderam. A versão local foi mantida e a tentativa foi registrada.'
        : 'Texto consultado com sucesso em fonte oficial.')
    } catch (err) {
      setRefreshMessage(err.message || 'Erro ao atualizar a Constituição.')
    } finally {
      setUpdating(false)
    }
  }

  const explain = async (articleId, articleLabel, artText) => {
    setLoadingId(articleId)
    setAiExpl({ articleId, articleLabel, text: '', error: '' })
    try {
      const r = await askAI(
        `Explique de forma didática para estudo jurídico o dispositivo abaixo. Use no máximo 4 frases completas, linguagem clara e não termine no meio de uma frase. Ao final, inclua uma ressalva curta para conferir a fonte oficial.\n\n${articleLabel}: ${artText}`,
        '',
        1800
      )
      setAiExpl({ articleId, articleLabel, text: r, error: '' })
    } catch (err) {
      setAiExpl({
        articleId,
        articleLabel,
        text: '',
        error: err.message || 'Nao foi possivel gerar a explicacao agora.',
      })
    } finally {
      setLoadingId(null)
    }
  }

  const saveArticleNote = (articleId, articleLabel) => {
    setNote('constitution', articleId, notes[`constitution:${articleId}`]?.text || '', { label: articleLabel })
    setSavedArticleId(articleId)
    window.setTimeout(() => setSavedArticleId((current) => current === articleId ? null : current), 2200)
  }

  return (
    <div className="fade-in">
      <LegalNotice>
        Fonte atualizável pelo Planalto, Senado Federal e Câmara dos Deputados. Suas notas e favoritos ficam separados por artigo para preservar o histórico mesmo quando o texto legal for atualizado.
      </LegalNotice>
      <div className="flex gap-2 flex-wrap mb-4">
        {Object.keys(CF_DATA).map((k) => (
          <button key={k} onClick={() => { setQuery(k); search(k) }}
            className="px-3 py-1.5 border border-gray-200 dark:border-gray-700 rounded-full text-xs text-gray-500 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300 transition-colors">
            {k.toUpperCase()}
          </button>
        ))}
        <button onClick={refresh} disabled={updating} className="btn-primary text-xs">
          {updating ? 'Atualizando...' : 'Atualizar fonte oficial'}
        </button>
        {constitution?.fetchedAt && !constitution.stale && (
          <span className="chip bg-teal-50 text-teal-700 border-teal-200">
            Fonte oficial consultada em {new Date(constitution.fetchedAt).toLocaleString('pt-BR')}
          </span>
        )}
        {constitution?.fetchedAt && constitution.stale && (
          <span className="chip bg-amber-50 text-amber-800 border-amber-200">
            Versão local de {new Date(constitution.fetchedAt).toLocaleString('pt-BR')}
            {constitution.checkedAt ? ` · tentativa em ${new Date(constitution.checkedAt).toLocaleString('pt-BR')}` : ''}
          </span>
        )}
      </div>
      {refreshMessage && (
        <div className={`mb-4 rounded border px-3 py-2 text-xs ${constitution?.stale ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-teal-200 bg-teal-50 text-teal-800'}`}>
          {refreshMessage}
        </div>
      )}
      <div className="flex gap-2 mb-4">
        <input className="input flex-1" placeholder="Buscar artigo, palavra ou sigla (ex: art. 5, TCU)..." value={query}
          onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} />
        <button className="btn-primary" onClick={() => search()}>Buscar</button>
        <button className="btn-secondary" onClick={() => {setQuery(''); setResult(null); setPage(0)}}>Todos</button>
      </div>
      <div className="flex flex-wrap gap-3 mb-3 text-xs items-center">
        <button className="btn-secondary" onClick={() => { setPage(0); setResult({title:'Revisões constitucionais pendentes', ch:'Pelo seu histórico de estudo', arts:data.filter(a => articleStudy[a.id || a.n.toLowerCase().replace(/\s+/g,'-')]?.dueAt <= Date.now())}) }}>Revisar estudados</button>
        <span>{Object.keys(articleStudy).length} dispositivos marcados · confiança autodeclarada</span>
        {safeSource(constitution?.sourceUrl) && <a className="underline" target="_blank" rel="noreferrer" href={safeSource(constitution.sourceUrl)}>Abrir fonte do texto</a>}
      </div>

      <div className="card overflow-hidden p-0">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-800">
          <h2 className="text-sm font-medium">{selected.title}</h2>
          <span className="chip bg-brand-50 text-brand-700 border-brand-200">{selected.ch}</span>
        </div>
        <div className="divide-y divide-gray-100 dark:divide-gray-800 max-h-96 overflow-y-auto">
          {selected.arts.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-gray-500">
              Nenhum artigo semelhante foi encontrado.
            </div>
          )}
          {visibleArticles.map((a, index) => {
            const articleId = a.id || a.n.toLowerCase().replace(/\s+/g, '-')
            const noteKey = `constitution:${articleId}`
            return (
            <div key={`${articleId}-${index}`} className="px-4 py-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-brand-600">{a.n}</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => explain(articleId, a.n, a.t)}
                    disabled={loadingId !== null}
                    className="text-xs text-gray-400 hover:text-brand-600 disabled:cursor-wait disabled:opacity-60"
                  >
                    {loadingId === articleId ? 'Explicando...' : '✦ Explicar'}
                  </button>
                  <button onClick={() => toggleFavorite('constitution', articleId)}
                    className={`text-sm ${favorites[noteKey] ? 'text-amber-400' : 'text-gray-300 hover:text-amber-400'}`}>
                    {favorites[noteKey] ? '★' : '☆'}
                  </button>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">{a.t}</p>
              <div className="flex flex-wrap gap-2 items-center mt-3 text-xs">
                <label>Registrar estudo e confiança: <select aria-label={`Confiança em ${a.n}`} className="select" value="" onChange={e => studyArticle(articleId, Number(e.target.value))}><option value="">Selecionar</option><option value="1">1 · Preciso retomar</option><option value="2">2 · Tenho dúvidas</option><option value="3">3 · Consigo explicar</option><option value="4">4 · Aplico em casos</option><option value="5">5 · Resolvo com segurança</option></select></label>
                {articleStudy[articleId] && <span>Estudado · confiança {articleStudy[articleId].confidence}/5 · revisar {new Date(articleStudy[articleId].dueAt).toLocaleDateString('pt-BR')}</span>}
              </div>
              {aiExpl?.articleId === articleId && (
                <div className="mt-3 min-w-0 rounded-md border-l-4 border-brand-400 bg-brand-50 px-3 py-3 dark:bg-brand-900/20" aria-live="polite">
                  <div className="mb-1 flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-brand-700 dark:text-brand-200">
                      Explicação IA · {aiExpl.articleLabel}
                    </span>
                    {loadingId === articleId && <span className="text-xs text-gray-500">Gerando...</span>}
                  </div>
                  {aiExpl.text && (
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                      {aiExpl.text}
                    </p>
                  )}
                  {aiExpl.error && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200" role="alert">
                      <span>{aiExpl.error}</span>
                      <button className="font-medium underline" onClick={() => explain(articleId, a.n, a.t)}>
                        Tentar novamente
                      </button>
                    </div>
                  )}
                </div>
              )}
              <textarea
                className="input h-16 resize-none mt-3 text-xs"
                placeholder="Anotacoes deste artigo..."
                value={notes[noteKey]?.text || ''}
                onChange={(e) => setNote('constitution', articleId, e.target.value, { label: a.n })}
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className={`text-[11px] ${savedArticleId === articleId ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-400'}`} aria-live="polite">
                  {savedArticleId === articleId ? 'Anotação salva.' : 'Alterações preservadas automaticamente.'}
                </span>
                <div className="flex gap-2">
                  <button className="btn-secondary text-xs" onClick={() => setPanel('anotacoes')}>Ver em Anotações</button>
                  <button className="btn-primary text-xs" onClick={() => saveArticleNote(articleId, a.n)}>Salvar anotação</button>
                </div>
              </div>
            </div>
          )})}
        </div>
      </div>
      <div className="flex gap-3 items-center mt-3 text-sm"><button className="btn-secondary" disabled={page === 0} onClick={() => setPage(p => p-1)}>Anterior</button><span>Página {page+1} de {Math.max(1,Math.ceil(selected.arts.length/12))}</span><button className="btn-secondary" disabled={(page+1)*12 >= selected.arts.length} onClick={() => setPage(p => p+1)}>Próxima</button></div>
    </div>
  )
}

// ─── Quiz ───────────────────────────────────────────────────────────────────────
export function Quiz() {
  const [qs, setQs]         = useState([])
  const [answered, setAnswered] = useState(0)
  const [correct, setCorrect]   = useState(0)
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState('')
  const [cfg, setCfg] = useState({ tema: 'Direitos Fundamentais', dif: 'Médio', num: 2, foco: 'Conceitos gerais' })

  const gerar = async () => {
    setLoading(true); setQs([]); setError(''); setAnswered(0); setCorrect(0)
    try {
      const r = await askAIJSON(
        `Gere ${cfg.num} questão(ões) de múltipla escolha sobre ${cfg.tema}, nível ${cfg.dif}, foco ${cfg.foco}. JSON apenas sem markdown: {"questoes":[{"pergunta":"...","alternativas":["A) ...","B) ...","C) ...","D) ..."],"correta":0,"explicacao":"..."}]}`
      )
      if (!Array.isArray(r.questoes) || r.questoes.length === 0 || r.questoes.some(q => typeof q.pergunta !== 'string' || !Array.isArray(q.alternativas) || q.alternativas.length !== 4 || q.alternativas.some(a => typeof a !== 'string') || !Number.isInteger(q.correta) || q.correta < 0 || q.correta > 3)) {
        throw new Error('A IA nao retornou questoes validas. Tente gerar novamente.')
      }
      setQs(r.questoes.map((q) => ({ ...q, answered: null })))
    } catch (err) {
      setError(err.message || 'Nao foi possivel gerar as questoes agora.')
    }
    finally { setLoading(false) }
  }

  const responder = (qi, ai) => {
    if (qs[qi].answered !== null) return
    setQs((prev) => prev.map((q, i) => i === qi ? { ...q, answered: ai } : q))
    setAnswered((n) => n + 1)
    if (ai === qs[qi].correta) setCorrect((n) => n + 1)
  }

  return (
    <div className="fade-in">
      <LegalNotice>
        Questoes geradas por IA podem conter erro, omissao ou referencia incompleta. Use como treino e valide fundamentos em doutrina, lei e fonte oficial.
      </LegalNotice>
      {/* Placar */}
      <div className="card flex items-center gap-4 mb-5">
        <div className="w-14 h-14 rounded-full border-[3px] border-brand-600 flex flex-col items-center justify-center flex-shrink-0">
          <span className="text-xl font-medium text-brand-600">{correct}</span>
          <span className="text-[9px] text-gray-400">acertos</span>
        </div>
        <div>
          <p className="text-sm font-medium">Desempenho da sessão</p>
          <p className="text-xs text-gray-500 mt-0.5">
            {answered === 0 ? 'Nenhuma questão respondida ainda.' : `${correct} de ${answered} — ${Math.round((correct / answered) * 100)}% de aproveitamento`}
          </p>
        </div>
      </div>

      {/* Setup */}
      <div className="card mb-5">
        <h3 className="text-sm font-medium mb-4">Configurar questões</h3>
        <div className="grid grid-cols-2 gap-3 mb-4">
          {[
            ['Tema', 'tema', ['Direitos Fundamentais','Direito Penal','Direito Civil','Direito Administrativo','Processo Civil','Processo Penal','Direito Constitucional','Direito Tributário']],
            ['Dificuldade', 'dif', ['Fácil','Médio','Difícil','Concurso']],
            ['Quantidade', 'num', ['1','2','3']],
            ['Foco', 'foco', ['Conceitos gerais','Artigos específicos','Jurisprudência','Casos práticos']],
          ].map(([label, key, opts]) => (
            <div key={key}>
              <label className="label">{label}</label>
              <select className="select w-full" value={cfg[key]} onChange={(e) => setCfg({ ...cfg, [key]: key === 'num' ? Number(e.target.value) : e.target.value })}>
                {opts.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          ))}
        </div>
        <button className="btn-primary w-full justify-center" onClick={gerar} disabled={loading}>
          {loading ? 'Gerando questões...' : '✦ Gerar questões com IA'}
        </button>
        {error && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200" role="alert">
            <span>{error}</span>
            <button className="font-medium underline whitespace-nowrap" onClick={gerar} disabled={loading}>
              Tentar novamente
            </button>
          </div>
        )}
      </div>

      {/* Questões */}
      {qs.map((q, qi) => (
        <div key={qi} className="card mb-4">
          <div className="flex gap-2 mb-3">
            <span className="chip bg-gray-50 text-gray-600 border-gray-200">Q{qi + 1}</span>
            <span className="chip chip-media">{cfg.dif}</span>
          </div>
          <p className="text-sm font-medium leading-relaxed mb-4">{q.pergunta}</p>
          {q.alternativas.map((a, ai) => {
            const state = q.answered !== null ? (ai === q.correta ? 'correct' : ai === q.answered ? 'wrong' : 'neutral') : 'idle'
            return (
              <button key={ai} onClick={() => responder(qi, ai)} disabled={q.answered !== null}
                className={`flex w-full text-left gap-3 items-start px-3 py-2.5 rounded-lg border mb-2 text-sm cursor-pointer transition-colors leading-snug ${
                  state === 'correct' ? 'border-teal-400 bg-teal-50 text-teal-800 dark:bg-teal-900/20' :
                  state === 'wrong'   ? 'border-red-300 bg-red-50 text-red-800 dark:bg-red-900/20' :
                  state === 'neutral' ? 'border-gray-200 dark:border-gray-700 opacity-60' :
                  'border-gray-200 dark:border-gray-700 hover:border-brand-300 hover:bg-brand-50 dark:hover:bg-brand-900/20'
                }`}>
                {a}
              </button>
            )
          })}
          {q.answered !== null && (
            <div className="mt-3 pl-3 border-l-4 border-brand-400 bg-brand-50 dark:bg-brand-900/20 py-2 pr-3 rounded-r-lg">
              <p className="text-xs font-medium text-brand-700 mb-1">✦ Explicação</p>
              <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed">{q.explicacao}</p>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ─── Calculadora de Pena ────────────────────────────────────────────────────────
export function Pena() {
  const { penalCode, updateSource } = useLegalSourceStore()
  const [form, setForm] = useState({ crime: '', base: 4, aten: 0, agr: 0, multaDias: 10, tipo: 'privativa' })
  const [result, setResult] = useState(null)
  const [query, setQuery] = useState('')
  const [updating, setUpdating] = useState(false)

  const calc = () => {
    const final = Math.max(0, form.base - form.aten + form.agr)
    const regime = 'Não determinado'
    const obs = 'Esta conta é apenas aritmética. Não aplica o método trifásico, limites legais, frações, concurso de crimes, substituição, sursis ou regras de regime. Não representa dosimetria válida.'
    setResult({ final, regime, obs })
  }

  const refreshPenalCode = async () => {
    setUpdating(true)
    try { await updateSource('penalCode') }
    catch (err) { alert(err.message || 'Erro ao atualizar Codigo Penal.') }
    finally { setUpdating(false) }
  }

  const catalog = penalCode?.penalCatalog || []
  const filtered = catalog.filter((item) =>
    !query || item.article.toLowerCase().includes(query.toLowerCase()) ||
    item.penalty.toLowerCase().includes(query.toLowerCase()) ||
    item.fullText.toLowerCase().includes(query.toLowerCase())
  ).slice(0, 20)

  useEffect(() => {
    if (!penalCode) refreshPenalCode()
  }, [])

  return (
    <div className="fade-in">
      <LegalNotice>
        Catálogo de dispositivos extraídos do texto oficial. A conta abaixo é um exercício aritmético e não cobre a dosimetria do Código Penal. Multa e restrição de direitos não são convertidas em anos de prisão.
      </LegalNotice>
      <div className="grid lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)] gap-4">
      <div className="card space-y-4">
        <h3 className="text-sm font-medium">Calculadora de Pena</h3>
        <div>
          <label className="label">Crime</label>
          <input className="input" value={form.crime} onChange={(e) => setForm({ ...form, crime: e.target.value })} placeholder="Ex: Roubo simples (Art. 157 CP)" />
        </div>
        <div>
          <label className="label">Tipo de pena</label>
          <select className="select w-full" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
            <option value="privativa">Privativa de liberdade</option>
            <option value="restritiva">Restritiva de direitos / substituicao</option>
            <option value="multa">Multa</option>
          </select>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[['Pena base (anos)', 'base'], ['Atenuantes', 'aten'], ['Agravantes', 'agr']].map(([l, k]) => (
            <div key={k}>
              <label className="label">{l}</label>
              <input type="number" className="input" min={0} step={0.5} value={form[k]} onChange={(e) => setForm({ ...form, [k]: parseFloat(e.target.value) || 0 })} />
            </div>
          ))}
        </div>
        <div>
          <label className="label">Dias-multa, se aplicavel</label>
          <input type="number" className="input" min={0} value={form.multaDias} onChange={(e) => setForm({ ...form, multaDias: Number(e.target.value) || 0 })} />
        </div>
        <button className="btn-primary w-full justify-center" onClick={calc}>Conferir valores informados</button>

        {result && (
          <div className="bg-gray-50 dark:bg-gray-800 rounded-xl p-4 space-y-3">
            {form.tipo === 'privativa' && <div className="grid grid-cols-2 gap-4">
              <div><div className="text-2xl font-medium">{result.final.toFixed(1)} anos</div><div className="text-xs text-gray-500">Resultado aritmético</div></div>
              <div><div className="text-xl font-medium text-brand-600">{result.regime}</div><div className="text-xs text-gray-500">Regime inicial</div></div>
            </div>}
            {form.tipo === 'restritiva' && <p className="text-sm">Substituição por restritiva de direitos exige análise dos requisitos legais; não há conversão automática neste módulo.</p>}
            <p className="text-xs text-gray-500 pt-2 border-t border-gray-200 dark:border-gray-700">{result.obs}</p>
            {form.tipo === 'multa' && <p className="text-xs text-gray-500">Multa informada: {form.multaDias} dias-multa. O valor depende da situacao economica e parametros legais.</p>}
          </div>
        )}
      </div>
      <div className="card">
        <div className="flex gap-2 items-center mb-3">
          <div className="flex-1">
            <h3 className="text-sm font-medium">Catalogo de penas do Codigo Penal</h3>
            <p className="text-xs text-gray-500 mt-1">{penalCode ? `${penalCode.penalCatalog?.length || 0} dispositivos com pena encontrados` : 'Atualize a fonte oficial para preencher o catalogo.'}</p>
          </div>
          <button className="btn-primary text-xs" onClick={refreshPenalCode} disabled={updating}>{updating ? 'Atualizando...' : 'Atualizar CP'}</button>
        </div>
        <input className="input mb-3" placeholder="Buscar crime, artigo ou pena..." value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="space-y-2 max-h-[420px] overflow-y-auto">
          {filtered.length ? filtered.map((item, index) => (
            <button key={`${item.id}-${index}`} className="w-full text-left border border-gray-200 dark:border-gray-800 rounded-lg p-3 hover:border-brand-400 transition-colors"
              onClick={() => setForm({ ...form, crime: item.article })}>
              <div className="flex gap-2 items-center mb-1">
                <span className="text-xs font-medium text-brand-600">{item.article}</span>
                {item.types.map((type) => <span key={type} className="chip bg-gray-50 text-gray-500 border-gray-200">{type}</span>)}
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2">{item.penalty}</p>
            </button>
          )) : <p className="text-sm text-gray-400 py-8 text-center">Nenhuma pena carregada/encontrada.</p>}
        </div>
      </div>
      </div>
    </div>
  )
}

// ─── Config ─────────────────────────────────────────────────────────────────────
export function Config() {
  const { darkMode, toggleDarkMode } = useUIStore()
  const [backupStatus, setBackupStatus] = useState('')

  const exportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Legal Flow OS',
      ...getAppStateSnapshot(),
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `legal-flow-backup-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    setBackupStatus('Backup exportado.')
  }

  const importBackup = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      if (data?.app !== 'Legal Flow OS' || typeof data.version !== 'number') {
        throw new Error('Arquivo de backup inválido.')
      }
      if (!window.confirm('Importar este backup substituirá os dados atuais das áreas incluídas. Continuar?')) return
      hydrateAppState(data)
      setBackupStatus('Backup importado com sucesso.')
    } catch (error) {
      setBackupStatus(error.message || 'Não foi possível importar o backup.')
    }
  }

  return (
    <div className="fade-in max-w-2xl space-y-4">
      <div className="card space-y-4">
        <h3 className="text-sm font-medium">Configurações</h3>
        <div className="flex items-center justify-between py-2 border-b border-gray-100 dark:border-gray-800">
          <div><p className="text-sm">Tema escuro</p><p className="text-xs text-gray-500">Alterna entre claro e escuro</p></div>
          <button onClick={toggleDarkMode} className={`w-12 h-6 rounded-full transition-colors ${darkMode ? 'bg-brand-600' : 'bg-gray-200'} relative`}>
            <div className={`w-5 h-5 bg-white rounded-full absolute top-0.5 transition-transform ${darkMode ? 'translate-x-6' : 'translate-x-0.5'}`} />
          </button>
        </div>
        <div className="py-2">
          <p className="text-sm font-medium mb-1">IA server-side</p>
          <p className="text-xs text-gray-500 mb-2">As chaves de IA devem ficar no servidor. Configure <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded">GEMINI_API_KEY</code> ou <code className="bg-gray-100 dark:bg-gray-800 px-1 rounded">ANTHROPIC_API_KEY</code> no ambiente de deploy.</p>
          <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3 text-xs font-mono text-gray-500">Frontend -&gt; /api/ai -&gt; provedor de IA</div>
        </div>
      </div>
      <div className="card">
        <h3 className="text-sm font-medium">Backup dos dados</h3>
        <p className="mt-1 text-xs leading-relaxed text-gray-500">Inclui Formação (OAB, TCC, avaliações, escrita e revisão constitucional), disciplinas, textos extraídos, análises, anotações, tarefas, agenda, metas e estudos. Não inclui arquivos originais ou áudio bruto. O arquivo permanece no seu computador.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn-primary" onClick={exportBackup}>Exportar backup</button>
          <button className="btn-secondary" onClick={() => {
            const recovery = localStorage.getItem('lf-before-cloud')
            if (!recovery) { setBackupStatus('Nenhuma cópia anterior à sincronização disponível.'); return }
            const url = URL.createObjectURL(new Blob([recovery], {type:'application/json'})); const a = document.createElement('a'); a.href = url; a.download = 'legal-flow-antes-da-sincronizacao.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000)
          }}>Recuperar cópia antes da sincronização</button>
          <label className="btn-secondary cursor-pointer">
            Importar backup
            <input type="file" accept="application/json,.json" className="hidden" onChange={importBackup} />
          </label>
        </div>
        {backupStatus && <p className="mt-3 text-xs text-gray-600 dark:text-gray-300" role="status">{backupStatus}</p>}
      </div>
    </div>
  )
}
