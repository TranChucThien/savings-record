import {
  signIn, signOut, onUser, preloadAuth, isInAppBrowser, listSnapshots, saveSnapshot, deleteSnapshot, localList, localClear,
  getSettings, saveSettings, localSettings,
} from './db.js'
import { sampleSnapshots } from './sample.js?v=9'

import { estimatedPurchase, interval, monthly, recordFlows } from './flow.js?v=10'
import { sum, computeTotals, annualReport, goldPosition, milestones, periodOf, monthsBetween, monthlyGrowth, balanceHistory, goldHistory } from './analysis.js?v=11'
import { compareAccounts, amountWarnings } from './entry.js?v=11'

import { moneyWords, sparkPath, heatLevels, changeLabel } from './dashboard.js?v=6'

import { calendarRows, savingValues, seriesStats, flowAnnotations } from './flow-charts.js?v=7'

const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => [...el.querySelectorAll(s)]

const CATS = [
  { key: 'cash', label: 'Ngân hàng', color: '--s1' },
  { key: 'gold', label: 'Vàng', color: '--s2' },
  { key: 'stocks', label: 'Cổ phiếu', color: '--s3' },
]

const state = { user: null, snaps: [], settings: {}, range: 0, editing: null }
const charts = {}

// ---------- Format helpers ----------
const vnd = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(n || 0)) + ' ₫'
const compact = (n) => {
  const a = Math.abs(n)
  const f = (v, d) => String(+v.toFixed(d)).replace('.', ',')
  if (a >= 1e9) return f(n / 1e9, 2) + ' tỷ'
  if (a >= 1e6) return f(n / 1e6, 1) + ' tr'
  if (a >= 1e3) return f(n / 1e3, 0) + 'k'
  return String(Math.round(n))
}
const pct = (n) => (n >= 0 ? '+' : '') + n.toFixed(1).replace('.', ',') + '%'
const fmtDate = (d) => d.split('-').reverse().join('/')
const today = () => {
  const d = new Date()
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const parseMoney = (s) => Number(String(s).replace(/[^\d]/g, '')) || 0
const fmtMoneyInput = (n) => (n ? new Intl.NumberFormat('vi-VN').format(n) : '')
const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

function toast(msg) {
  const t = $('#toast')
  t.textContent = msg
  t.classList.add('show')
  clearTimeout(toast._t)
  toast._t = setTimeout(() => t.classList.remove('show'), 2400)
}

// Thay đổi giữa 2 lần ghi nhận = tiết kiệm thêm (vốn tăng) + do giá (lãi/lỗ chưa chốt thay đổi)
const flowBetween = (a, b) => ({ saved: b.capital - a.capital, market: b.gain - a.gain })

const birthYear = $('#birth-year')
birthYear.max = new Date().getFullYear()
const birthYearKey = () => 'sr-birth-year-' + (uid() || 'guest')
birthYear.oninput = () => {
  if (birthYear.value && birthYear.validity.valid) {
    try { localStorage.setItem(birthYearKey(), birthYear.value) } catch {}
  }
  renderGoal()
  renderAnalysis()
}

const forecastDate = (date, n) => {
  const [y, m] = date.split('-').map(Number)
  const d = new Date(y, m - 1 + Math.ceil(n), 1)
  const year = d.getFullYear()
  const age = year - birthYear.valueAsNumber
  const label = birthYear.validity.valid && age >= 0 ? ` · ${age} tuổi` : ''
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${year}${label}`
}
const signed = (n) => (n >= 0 ? '+' : '−') + compact(Math.abs(n))
const monthLabel = (date) => `T${+date.slice(5, 7)}/${date.slice(2, 4)}`

// ---------- Auth / chế độ lưu ----------
// Không đăng nhập (guest) → lưu localStorage trên máy. Đăng nhập → Firestore.
const uid = () => state.user?.uid || null
const GUEST_KEY = 'sr-guest'
const isGuest = () => { try { return localStorage.getItem(GUEST_KEY) === '1' } catch (e) { return false } }
let justSignedIn = false

async function login(errEl) {
  if (errEl) errEl.textContent = ''
  if (isInAppBrowser()) {
    const msg = 'Trình duyệt trong app (Zalo/Facebook...) không hỗ trợ đăng nhập Google. Hãy mở trang này bằng Safari hoặc Chrome.'
    return errEl ? (errEl.textContent = msg) : toast(msg)
  }
  justSignedIn = true
  startAuth()
  try { await signIn() } catch (e) {
    justSignedIn = false
    if (e.code !== 'auth/popup-closed-by-user') (errEl ? (errEl.textContent = e.message) : toast(e.message))
  }
}
$('#btn-login').onclick = () => login($('#login-error'))
$('#btn-login-top').onclick = () => login()
$('#btn-login-banner').onclick = () => login()
$('#btn-guest').onclick = () => {
  try { localStorage.setItem(GUEST_KEY, '1') } catch (e) {}
  showApp()
}
$('#btn-logout').onclick = async () => {
  try { localStorage.removeItem(GUEST_KEY) } catch (e) {}
  if (state.user) return signOut() // onUser(null) sẽ đưa về màn hình đăng nhập
  showLogin()
}

function showLogin() {
  $('#app').classList.add('hidden')
  $('#login').classList.remove('hidden')
}
const hideLoading = () => $('#loading').classList.add('hidden')

// Firebase Auth chỉ khởi động khi không ở chế độ trên máy, hoặc khi bấm đăng nhập
let authStarted = false
function startAuth() {
  if (authStarted) return
  authStarted = true
  onUser(async (u) => {
    state.user = u
    if (u) {
      try { localStorage.removeItem(GUEST_KEY) } catch (e) {}
      if (justSignedIn) await offerUpload()
      justSignedIn = false
      await showApp()
    } else if (!isGuest()) showLogin()
    hideLoading()
  }).catch((e) => {
    console.error(e)
    authStarted = false
    $('#login-error').textContent = 'Không kết nối được Firebase — vẫn có thể dùng chế độ trên máy.'
    if (!isGuest()) showLogin()
    hideLoading()
  })
}

// Vừa đăng nhập mà trên máy có dữ liệu → hỏi đẩy lên cloud
async function offerUpload() {
  const local = localList()
  if (!local.length) return
  if (!confirm(`Trên máy có ${local.length} ghi nhận chưa lưu cloud. Đẩy lên tài khoản này?\n(Ngày trùng sẽ ghi đè bản trên cloud.)`)) return
  try {
    for (const s of local) await saveSnapshot(uid(), s)
    localClear()
    const ls = localSettings()
    if (ls.goal && !(await getSettings(uid())).goal) await saveSettings(uid(), ls)
    toast(`Đã đẩy ${local.length} ghi nhận lên cloud ✓`)
  } catch (e) {
    console.error(e)
    toast('Đẩy lên cloud thất bại: ' + (e.code || e.message))
  }
}

async function showApp() {
  const u = state.user
  $('#login').classList.add('hidden')
  $('#app').classList.add('hidden')
  $('#loading').classList.remove('hidden')
  $('#mode-badge').textContent = u ? 'Cloud' : 'Trên máy'
  $('#mode-badge').className = 'badge ' + (u ? 'badge-cloud' : 'badge-local')
  $('#mode-badge').title = u ? 'Đang lưu trên Firestore: ' + (u.email || '') : 'Đang lưu trong trình duyệt này'
  $('#guest-banner').classList.toggle('hidden', !!u)
  $('#btn-login-top').classList.toggle('hidden', !!u)
  $('#avatar').classList.toggle('hidden', !u?.photoURL)
  $('#avatar').src = u?.photoURL || ''
  $('#avatar').title = u?.email || ''
  $('#btn-logout').textContent = u ? 'Đăng xuất' : 'Thoát'
  birthYear.value = birthYear.defaultValue
  try { birthYear.value = localStorage.getItem(birthYearKey()) || birthYear.defaultValue } catch {}
  flowYear = null
  byRecord = false
  $('#analysis-year').replaceChildren()
  $('#monthly-plan').value = ''
  $('#gold-price').value = ''
  draftDirty = false
  $('#draft-status').textContent = ''
  state.snaps = []
  state.settings = {}
  await reload()
  if (state.user !== u) return
  resetForm()
  restoreDraft()
  $('#app').classList.remove('hidden')
  hideLoading()
  renderCharts()
}

async function reload() {
  try {
    const owner = uid()
    const [snapshots,settings] = await Promise.all([listSnapshots(owner), getSettings(owner)])
    if (owner !== uid()) return
    state.snaps = snapshots
    state.settings = settings
  } catch (e) {
    console.error(e)
    toast('Không tải được dữ liệu: ' + (e.code || e.message))
  }
  renderOverview()
  renderHistory()
  renderReminder()
  if ($('#tab-flow').classList.contains('active')) renderFlow()
  if (!state.snaps.length && $('#tab-analysis').classList.contains('active')) renderAnalysis()
}

// ---------- Tabs ----------
function goto(tab) {
  $('#page-title').textContent = $('.tab[data-tab="' + tab + '"]').textContent.trim()
  $$('.tab').forEach(b => {
    const active = b.dataset.tab === tab
    b.classList.toggle('active', active)
    if (active) b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
  })
  $$('.page').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tab))
  if (tab === 'flow') renderFlow()
  if (tab === 'analysis') renderAnalysis()
  if (tab === 'overview') renderCharts()
  window.scrollTo({ top: 0 })
}
$$('.tab').forEach((b) => (b.onclick = () => goto(b.dataset.tab)))
$$('[data-goto]').forEach((b) => (b.onclick = () => goto(b.dataset.goto)))

// ---------- Theme ----------
$('#btn-theme').onclick = () => {
  const dark = document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches
  const next = dark ? 'light' : 'dark'
  document.documentElement.dataset.theme = next
  try { localStorage.setItem('sr-theme', next) } catch (e) {}
  renderCharts()
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => renderCharts())
document.fonts?.ready.then(() => renderCharts())

// ---------- Overview ----------
function renderPortfolio(last, totals) {
  const path = sparkPath(state.snaps.map(s => computeTotals(s).total))
  $('#sparkline').innerHTML = `<defs><linearGradient id="mint" x2="0" y2="1">
    <stop stop-color="#89ffcf" stop-opacity=".4"/><stop offset="1" stop-color="#89ffcf" stop-opacity="0"/>
    </linearGradient></defs><path d="${path} L360 105 H0 Z" fill="url(#mint)"/>
    <path d="${path}" stroke="#96ffd6" stroke-width="2.5" fill="none" vector-effect="non-scaling-stroke"/>`
  const recent = monthly(state.snaps).at(-1)
  $('#overview-month').textContent = recent ? 'Dòng tiền · ' + monthLabel(recent.month) : 'Dòng tiền'
  $('#overview-metrics').innerHTML = metrics(recent || {income:null,spent:null,saved:null})
  if (!recent) $('#overview-metrics').insertAdjacentHTML('beforeend','<p class="hint">Nhập thu nhập trong Ghi nhận để xem dòng tiền.</p>')
  $('#donut-total').textContent = compact(totals.total)
  let offset = 0
  $('#donut').innerHTML = CATS.map(c => {
    if (!totals[c.key] || !totals.total) return ''
    const share = 100 * totals[c.key] / totals.total
    const length = share === 100 ? 100 : Math.max(share * .85, share - .65)
    const segment = `<circle cx="60" cy="60" r="51" pathLength="100" fill="none" stroke="var(${c.color})" stroke-width="14"
      stroke-dasharray="${length} ${100-length}" stroke-dashoffset="${-offset}" data-asset="${c.key}"/>`
    offset += share
    return segment
  }).join('')
  $('#alloc-legend').innerHTML = CATS.map(c => `<button data-asset="${c.key}" aria-expanded="false">
    <i class="swatch" style="background:var(${c.color})"></i><span>${c.label}<strong>${vnd(totals[c.key])}</strong></span>
    <b>${precisePct(totals.total ? 100 * totals[c.key] / totals.total : 0)}</b></button>`).join('')
  const detail = $('#asset-detail')
  detail.replaceChildren()
  $$('.allocation [data-asset]').forEach(el => el.onclick = () => {
    const key = el.dataset.asset
    const expanded = !el.classList.contains('selected')
    $$('.allocation [data-asset]').forEach(node => {
      const active = expanded && node.dataset.asset === key
      node.classList.toggle('selected', active)
      if (node.tagName === 'BUTTON') node.setAttribute('aria-expanded', String(active))
    })
    detail.innerHTML = expanded ? (last[key] || []).map(r => {
      const name = escapeHtml(r.name || r.symbol || 'Chưa đặt tên')
      const quantity = key === 'gold' ? r.chi + ' chỉ' : key === 'stocks' ? r.qty + ' CP' : ''
      const amount = key === 'cash' ? r.amount : (r.chi ?? r.qty) * r.price
      return `<div><span>${name} ${escapeHtml(quantity)}</span><b>${vnd(amount)}</b></div>`
    }).join('') || '<p class="hint">Chưa có tài sản trong nhóm này.</p>' : ''
  })
  const gold = goldPosition(last)
  const name = last.gold?.length === 1 ? escapeHtml(last.gold[0].name || '') : ''
  $('#gold-card').innerHTML = `<div class="card-head"><h3><svg viewBox="0 0 32 24"><path d="M12 3h8l3 7H9ZM6 13h8l2 8H3ZM19 13h8l3 8H17Z"/></svg> Vàng ${name}</h3>
    <span>${gold.chi.toLocaleString('vi-VN')} chỉ</span></div>
    <strong class="gold-value">${vnd(gold.value)}</strong>
    ${gold.chi ? `<div class="gold-return">${changeMoney(gold.gain)} · ${precisePct(gold.performance)}</div>
    ${moneyStats([['Giá vốn TB / chỉ',vnd(gold.average)],['Giá ghi nhận / chỉ',vnd(gold.price)]])}
    <div class="gold-footer">${gold.gain < 0 && gold.recovery != null ? 'Cần tăng ' + precisePct(gold.recovery) + ' để hòa vốn' : 'Tổng vốn ' + vnd(gold.cost)}</div>`
    : '<p class="hint">Chưa ghi nhận số dư vàng.</p>'}`
}

function renderOverview() {
  const snaps = state.snaps
  const has = snaps.length > 0
  $('#empty-state').classList.toggle('hidden', has)
  $('#empty-cloud').classList.toggle('hidden', !state.user)
  $('#empty-guest').classList.toggle('hidden', !!state.user)
  $('#overview-content').classList.toggle('hidden', !has)
  if (!has) return

  const last = snaps.at(-1)
  const lt = computeTotals(last)
  const prev = snaps.at(-2)
  $('#hero-total').textContent = vnd(lt.total)
  $('#hero-date').textContent = '· ' + fmtDate(last.date)

  const d = $('#hero-delta')
  if (prev) {
    const p = computeTotals(prev)
    const diff = lt.total - p.total
    d.className = 'delta ' + (diff >= 0 ? 'up' : 'down')
    d.innerHTML = `${diff >= 0 ? '▲' : '▼'} ${vnd(Math.abs(diff))} (${p.total ? pct((diff / p.total) * 100) : '—'})
      <span class="muted">so với ${fmtDate(prev.date)}</span>`
    const f = flowBetween(p, lt)
    $('#hero-flow').innerHTML = `<span><i class="swatch s4"></i>Tiết kiệm thêm <b>${signed(f.saved)}</b></span>
      <span><i class="swatch s5"></i>Do giá <b>${signed(f.market)}</b></span>`
  } else {
    d.className = 'delta'
    d.innerHTML = '<span class="muted">Lần ghi nhận đầu tiên</span>'
    $('#hero-flow').innerHTML = ''
  }

  const ft = computeTotals(snaps[0])
  const growth = lt.total - ft.total
  const months = monthsBetween(snaps[0].date, last.date)
  const upDown = (n) => `<span class="${n >= 0 ? 'up' : 'down'}">${signed(n)}</span>`
  $('#since-start').innerHTML = snaps.length > 1 ? upDown(growth) : '—'
  $('#avg-save').innerHTML = months >= 0.5 ? upDown((lt.capital - ft.capital) / months) : '—'
  $('#total-gain').innerHTML = lt.gain ? upDown(lt.gain) : '0'

  renderPortfolio(last, lt)
  $('#stack-legend').innerHTML = CATS.map((c) =>
    `<span><i class="swatch" style="background:var(${c.color})"></i>${c.label}</span>`
  ).join('')

  renderGoal()
  renderCharts()
}

$$('#range button').forEach((b) => (b.onclick = () => {
  $$('#range button').forEach((x) => x.classList.toggle('active', x === b))
  state.range = +b.dataset.range
  renderCharts()
}))

function rangedSnaps() {
  if (!state.range) return state.snaps
  const end = state.snaps.at(-1).date.slice(0,7) + '-01'
  return state.snaps.filter(s => monthsBetween(s.date.slice(0,7) + '-01', end) < state.range)
}

// Vertical crosshair line at the hovered x
const crosshair = {
  id: 'crosshair',
  afterDatasetsDraw(chart) {
    const a = chart.tooltip?.getActiveElements?.()
    if (!a?.length) return
    const x = a[0].element.x
    const { top, bottom } = chart.chartArea
    const ctx = chart.ctx
    ctx.save()
    ctx.strokeStyle = cssVar('--muted')
    ctx.lineWidth = 1
    ctx.setLineDash([3, 3])
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke()
    ctx.restore()
  },
}

function baseOptions() {
  const grid = cssVar('--grid'), muted = cssVar('--muted'), text = cssVar('--text')
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 300 },
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: cssVar('--surface'),
        titleColor: text,
        bodyColor: cssVar('--text-2'),
        borderColor: cssVar('--border'),
        borderWidth: 1,
        padding: 12,
        boxPadding: 4,
        usePointStyle: true,
        titleFont: { family: 'Be Vietnam Pro', weight: '600' },
        bodyFont: { family: 'Be Vietnam Pro' },
      },
    },
    scales: {
      x: { grid: { display: false }, border: { color: grid }, ticks: { color: muted, maxRotation: 0, autoSkipPadding: 16 } },
      y: {
        grid: { color: grid }, border: { display: false },
        ticks: { color: muted, callback: (v) => compact(v), maxTicksLimit: 6 },
      },
    },
  }
}

function renderCharts() {
  if ($('#tab-analysis').classList.contains('active')) return renderAnalysis()
  if ($('#tab-flow').classList.contains('active')) return renderFlow()
  if (!$('#tab-overview').classList.contains('active') || !state.snaps.length) return
  if (!window.Chart) return
  Chart.defaults.font.family = 'Be Vietnam Pro'
  const snaps = rangedSnaps()
  const labels = snaps.map((s) => monthLabel(s.date))
  const totals = snaps.map(computeTotals)
  const accent = cssVar('--accent'), surface = cssVar('--surface'), text2 = cssVar('--text-2')

  charts.total?.destroy()
  const ctx = $('#chart-total').getContext('2d')
  const grad = ctx.createLinearGradient(0, 0, 0, 300)
  grad.addColorStop(0, accent + '33')
  grad.addColorStop(1, accent + '00')
  const values = totals.map(t => t.total)
  const high = values.indexOf(Math.max(...values)), low = values.indexOf(Math.min(...values))
  $('#extremes').innerHTML = [['Cao nhất',high],['Thấp nhất',low]].map(([text,i]) =>
    `<span>${text} · ${fmtDate(snaps[i].date)} <b>${vnd(values[i])}</b></span>`).join('')
  const opts = baseOptions()
  opts.plugins.tooltip.callbacks = {
    afterLabel: changeLabel,
    title: (i) => fmtDate(snaps[i[0].dataIndex].date),
    label: (i) => ` ${i.dataset.label}: ${vnd(i.raw)}`,
    footer: (i) => {
      const t = totals[i[0].dataIndex]
      return `Lãi/lỗ do giá: ${t.gain >= 0 ? '+' : '−'}${vnd(Math.abs(t.gain))}`
    },
  }
  opts.plugins.tooltip.footerColor = text2
  opts.plugins.tooltip.footerFont = { family: 'Be Vietnam Pro', weight: '500' }
  charts.total = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Tổng tài sản',
        data: totals.map((t) => t.total),
        borderColor: accent, backgroundColor: grad, fill: true, borderWidth: 2, tension: 0.3,
        pointRadius: values.map((_,i) => i === high || i === low ? 6 : snaps.length > 30 ? 0 : 3), pointHoverRadius: 5,
        pointBackgroundColor: values.map((_,i) => i === high ? accent : i === low ? cssVar('--bad') : accent), pointBorderColor: surface, pointBorderWidth: 2,
      }, {
        label: 'Vốn tự bỏ vào',
        data: totals.map((t) => t.capital),
        borderColor: text2, borderDash: [5, 4], borderWidth: 2, tension: 0.3, fill: false,
        pointRadius: 0, pointHoverRadius: 4, pointBackgroundColor: text2, pointBorderColor: surface, pointBorderWidth: 2,
      }],
    },
    options: opts,
    plugins: [crosshair],
  })

  charts.stack?.destroy()
  const sopts = baseOptions()
  sopts.scales.y.stacked = true
  sopts.scales.y.beginAtZero = true
  sopts.scales.x.stacked = true
  sopts.plugins.tooltip.itemSort = (a, b) => a.datasetIndex - b.datasetIndex
  sopts.plugins.tooltip.callbacks = {
    afterLabel: changeLabel,
    title: (i) => fmtDate(snaps[i[0].dataIndex].date),
    label: (i) => ` ${i.dataset.label}: ${vnd(i.raw)}`,
    footer: (i) => 'Tổng: ' + vnd(totals[i[0].dataIndex].total),
  }
  sopts.plugins.tooltip.footerColor = cssVar('--text')
  charts.stack = new Chart($('#chart-stack'), {
    type: 'line',
    data: {
      labels,
      datasets: CATS.map((c) => ({
        label: c.label,
        data: totals.map((t) => t[c.key]),
        borderColor: cssVar(c.color),
        backgroundColor: cssVar(c.color) + '59',
        fill: true, borderWidth: 2, tension: 0.3,
        pointRadius: 0, pointHoverRadius: 5,
        pointBackgroundColor: cssVar(c.color), pointBorderColor: surface, pointBorderWidth: 2,
      })),
    },
    options: sopts,
    plugins: [crosshair],
  })

  // Tiết kiệm thêm vs do giá: tính trên toàn bộ lịch sử rồi mới lọc theo khoảng thời gian
  const all = state.snaps.map(computeTotals)
  const flows = state.snaps.slice(1).map((sn, i) => ({ date: sn.date, ...flowBetween(all[i], all[i + 1]) }))
    .filter((f) => snaps.some((x) => x.date === f.date))
  charts.flow?.destroy()
  const fopts = baseOptions()
  fopts.interaction = { mode: 'index', intersect: false }
  fopts.scales.y.grid.color = (c) => (c.tick.value === 0 ? cssVar('--muted') : cssVar('--grid'))
  fopts.plugins.tooltip.callbacks = {
    afterLabel: changeLabel,
    title: (i) => {
      const k = i[0].dataIndex
      const prevDate = state.snaps[state.snaps.findIndex((x) => x.date === flows[k].date) - 1].date
      return `${fmtDate(prevDate)} → ${fmtDate(flows[k].date)}`
    },
    label: (i) => ` ${i.dataset.label}: ${i.raw >= 0 ? '+' : '−'}${vnd(Math.abs(i.raw))}`,
    footer: (i) => {
      const f = flows[i[0].dataIndex], t = f.saved + f.market
      return `Tổng thay đổi: ${t >= 0 ? '+' : '−'}${vnd(Math.abs(t))}`
    },
  }
  fopts.plugins.tooltip.footerColor = cssVar('--text')
  const bar = (label, key, color) => ({
    label, data: flows.map((f) => f[key]), backgroundColor: cssVar(color),
    borderRadius: 4, borderSkipped: false, maxBarThickness: 22, categoryPercentage: 0.7, barPercentage: 0.9,
  })
  charts.flow = new Chart($('#chart-flow'), {
    type: 'bar',
    data: { labels: flows.map((f) => monthLabel(f.date)), datasets: [bar('Tiết kiệm thêm', 'saved', '--s4'), bar('Do giá', 'market', '--s5')] },
    options: fopts,
  })
}

// ---------- Mục tiêu ----------
function renderGoal() {
  const goal = state.settings.goal
  const editing = !$('#goal-form').classList.contains('hidden')
  $('#goal-empty').classList.toggle('hidden', !!goal || editing)
  $('#goal-body').classList.toggle('hidden', !goal || editing)
  $('#btn-goal-edit').classList.toggle('hidden', editing)
  $('#btn-goal-edit').textContent = goal ? 'Sửa' : 'Đặt mục tiêu'
  if (!goal || !state.snaps.length) return

  const snaps = state.snaps, last = snaps.at(-1)
  const now = computeTotals(last).total
  const left = Math.max(0, goal.amount - now)
  const ratio = Math.min(1, now / goal.amount)
  const [gy, gm] = goal.deadline.split('-').map(Number)
  $('#goal-now').textContent = vnd(now)
  $('#goal-target').textContent = compact(goal.amount)
  $('#goal-deadline').textContent = `${gm}/${gy}`
  $('#goal-pct').textContent = (ratio * 100).toFixed(1).replace('.', ',') + '%'
  $('#goal-bar').style.width = ratio * 100 + '%'
  $('#goal-left').textContent = left ? compact(left) : '0'

  // Số tháng còn lại tính từ lần ghi nhận gần nhất đến cuối tháng hạn chót
  const monthsLeft = monthsBetween(last.date, `${gy}-${String(gm).padStart(2, '0')}-30`)
  const rate = monthlyGrowth(snaps[0], last)
  const st = $('#goal-status')

  if (!left) {
    $('#goal-need').textContent = '—'
    $('#goal-eta').textContent = 'Đã đạt 🎉'
    st.className = 'goal-status good'
    st.textContent = '✓ Đã đạt mục tiêu — đặt mục tiêu mới nhé!'
    return
  }
  $('#goal-need').textContent = monthsLeft > 0 ? compact(left / Math.max(1, monthsLeft)) : 'Quá hạn'
  if (rate > 0) {
    const need = left / rate
    $('#goal-eta').textContent = forecastDate(last.date, need)
    const onTrack = need <= monthsLeft
    st.className = 'goal-status ' + (onTrack ? 'good' : 'behind')
    st.textContent = onTrack
      ? `✓ Đúng tiến độ — tốc độ TB ${compact(rate)}/tháng`
      : `⚠ Chậm hơn kế hoạch — tốc độ TB ${compact(rate)}/tháng, cần ${compact(left / Math.max(1, monthsLeft))}/tháng`
  } else {
    $('#goal-eta').textContent = '—'
    st.className = 'goal-status behind'
    st.textContent = snaps.length > 1 ? '⚠ Tài sản chưa tăng, chưa ước tính được' : 'Cần ít nhất 2 lần ghi nhận để ước tính'
  }
}

function toggleGoalForm(show) {
  const goal = state.settings.goal
  $('#goal-form').classList.toggle('hidden', !show)
  $('#goal-form .amount-words')?.remove()
  if (show) {
    $('#g-amount').value = fmtMoneyInput(goal?.amount)
    const d = new Date()
    $('#g-deadline').value = goal?.deadline || `${d.getFullYear() + 1}-12`
    $('#btn-goal-del').classList.toggle('hidden', !goal)
    $('#g-amount').focus()
  }
  renderGoal()
}
$('#btn-goal-edit').onclick = () => toggleGoalForm(true)
$('#btn-goal-cancel').onclick = () => toggleGoalForm(false)
$('#g-amount').oninput = (e) => { e.target.value = fmtMoneyInput(parseMoney(e.target.value)) }

async function setGoal(goal) {
  const settings = { ...state.settings, goal }
  if (!goal) delete settings.goal
  try {
    await saveSettings(uid(), settings)
    state.settings = settings
    toggleGoalForm(false)
    toast(goal ? 'Đã lưu mục tiêu ✓' : 'Đã xoá mục tiêu')
  } catch (e) {
    toast('Lỗi khi lưu: ' + (e.code || e.message))
  }
}
$('#goal-form').onsubmit = (e) => {
  e.preventDefault()
  const amount = parseMoney($('#g-amount').value)
  const deadline = $('#g-deadline').value
  if (!amount || !/^\d{4}-\d{2}$/.test(deadline)) return toast('Nhập số tiền và hạn (tháng/năm)')
  setGoal({ amount, deadline })
}
$('#btn-goal-del').onclick = () => confirm('Xoá mục tiêu?') && setGoal(null)

// ---------- Nhắc ghi nhận đầu tháng ----------
function renderReminder() {
  const t = today(), ym = t.slice(0, 7)
  const last = state.snaps.at(-1)
  const show = !!last && !state.snaps.some((s) => s.date.startsWith(ym))
  $('#remind-banner').classList.toggle('hidden', !show)
  document.title = (show ? '● ' : '') + 'Saving Record'
  if (!show) return
  const days = Math.round((new Date(t) - new Date(last.date)) / 86400000)
  $('#remind-text').innerHTML = `<b>Chưa ghi nhận tháng ${+ym.slice(5)}/${ym.slice(0, 4)}.</b>
    Lần gần nhất: ${fmtDate(last.date)} (${days} ngày trước) — cập nhật số dư và giá để giữ chuỗi theo dõi.`
}

// ---------- Entry form ----------
// Preserve partially typed fields, including empty amounts and order, separately
// from saved records. A draft is local to this browser and signed-in account.
const entryGroups = ['rows-cash','rows-gold','rows-stocks','income','expenses']
const draftKey = () => 'sr-entry-v1:' + (uid() || 'guest')
let draftDirty = false
const deletedRows = []

function saveDraft() {
  draftDirty = true
  const draft = { editing:state.editing, date:$('#f-date').value, month:$('#period').value, note:$('#f-note').value }
  for (const group of entryGroups) {
    draft[group] = $$('#' + group + ' .row').map(row => ({
      values: $$('input',row).map(el => el.value),
      regular: row.dataset.kind === 'regular', manual: !!row.dataset.manualCost,
    }))
  }
  try {
    localStorage.setItem(draftKey(),JSON.stringify(draft))
    $('#draft-status').textContent = 'Đã lưu nháp trên trình duyệt này · Chưa lưu vào lịch sử'
  } catch {
    $('#draft-status').textContent = 'Không lưu được bản nháp. Hãy lưu ghi nhận trước khi đóng trang.'
  }
}

function clearDraft() {
  try { localStorage.removeItem(draftKey()) } catch {}
  draftDirty = false
  $('#draft-status').textContent = ''
}

function restoreDraft() {
  let draft
  try { draft = JSON.parse(localStorage.getItem(draftKey())) } catch { return }
  if (!draft || !entryGroups.every(group => Array.isArray(draft[group]))) return
  state.editing = draft.editing && state.snaps.some(s => s.date === draft.editing) ? draft.editing : null
  $('#f-date').value = draft.date
  $('#period').value = draft.month
  $('#f-note').value = draft.note
  $('#legacy-note').classList.toggle('hidden',!draft.note)
  for (const group of entryGroups) {
    $('#' + group).replaceChildren()
    for (const item of draft[group]) {
      const row = group === 'income' ? addIncome() : group === 'expenses'
        ? addExpense({ unusual:!item.regular }) : addRow(group.slice(5))
      $$('input', row).forEach((el,i) => { el.value = item.values[i] ?? '' })
      if (item.manual) row.dataset.manualCost = '1'
      if ($('.paid',row)) autoCost(row,true)
      if (group === 'expenses') validateExpense(row)
    }
  }
  draftDirty = true
  $('#entry-title').textContent = state.editing ? 'Sửa ghi nhận ' + fmtDate(state.editing) : 'Ghi nhận mới'
  $('#draft-status').textContent = 'Đã khôi phục bản nháp trên máy. Chọn Làm lại để bỏ nháp.'
  checkDate()
  updateSums()
}

function mayReplaceDraft() {
  return !draftDirty || confirm('Bỏ bản nháp hiện tại? Các thay đổi chưa lưu sẽ mất.')
}

function bindDelete(row) {
  $('.del',row).onclick = () => {
    deletedRows.push({ row, parent:row.parentNode, next:row.nextSibling })
    row.remove()
    $('#undo-area').classList.remove('hidden')
    updateSums()
    saveDraft()
  }
}
$('#check-amounts').onclick = () => $('#entry-warnings').scrollIntoView({block:'center'})
$('#undo-row').onclick = () => {
  const deleted = deletedRows.pop()
  if (!deleted) return
  const {row,parent,next} = deleted
  parent.insertBefore(row,next?.parentNode === parent ? next : null)
  if ($('.paid',row)) autoCost(row,true)
  $('#undo-area').classList.toggle('hidden',!deletedRows.length)
  updateSums()
  saveDraft()
}

function showAccountChanges(previous, record) {
  const rows = $$('#rows-cash .row')
  const changes = compareAccounts(previous?.cash,rows.map(row => ({
    name:$('.name',row).value, amount:parseMoney($('.amount',row).value),
  })))
  rows.forEach((row,i) => {
    const info = $('.account-difference',row)
    const change = changes[i]
    info.innerHTML = !previous ? '' : change
      ? `Lần trước ${vnd(change.before)} · ${changeMoney(change.difference)}`
      : 'Chưa có số dư cùng tên ở lần trước'
  })
  const warnings = amountWarnings(previous,record)
  $('#entry-warnings').textContent = warnings.length ? 'Kiểm tra lại số tiền trước khi lưu. ' + warnings.join(' · ') : ''
  $('#entry-warnings').classList.toggle('hidden',!warnings.length)
  $('#check-amounts').classList.toggle('hidden',!warnings.length)
}

function addRow(kind, data = {}) {
  const node = $('#tpl-' + kind).content.firstElementChild.cloneNode(true)
  const name = $('.name', node)
  name.value = data.name || data.symbol || ''
  if (kind === 'cash') $('.amount', node).value = fmtMoneyInput(data.amount)
  if (kind !== 'cash') {
    const qty = kind === 'gold' ? data.chi : data.qty
    const cost = data.cost || data.price || 0
    $('.qty', node).value = qty ?? ''
    $('.price', node).value = fmtMoneyInput(data.price)
    $('.cost', node).value = fmtMoneyInput(cost)
  }
  if (kind === 'cash') node.insertAdjacentHTML('beforeend','<small class="account-difference"></small>')
  bindDelete(node)
  $('#rows-' + kind).appendChild(node)
  if (kind !== 'cash') {
    if (state.editing) {
      $('.paid', node).value = fmtMoneyInput(data.paid)
      if (data.cost && !data.paid) node.dataset.manualCost = '1'
    }
    autoCost(node, true)
    if (!$('.paid', node).disabled && !data.cost && !data.paid) {
      $('.cost', node).value = ''
      autoCost(node)
    }
  }
  return node
}

// Auto-format money inputs as the user types: 12500000 -> 12.500.000
$('#entry-form').addEventListener('input', (e) => {
  const el = e.target
  if (el.classList.contains('money')) {
    const fromEnd = el.value.length - el.selectionStart
    el.value = el.closest('#income') && /^0+$/.test(el.value) ? '0' : fmtMoneyInput(parseMoney(el.value))
    const pos = Math.max(0, el.value.length - fromEnd)
    el.setSelectionRange(pos, pos)
  }
  if (el.id === 'f-date') {
    checkDate()
    $('#period').value = el.value.slice(0, 7)
    for (const r of $$('#rows-gold .row, #rows-stocks .row')) autoCost(r)
  }
  const row = el.closest('.row-gold, .row-stocks')
  if (row) {
    $('.amount-words', row)?.remove()
    if (el.matches('.cost')) row.dataset.manualCost = el.value ? '1' : ''
    if (el.matches('.paid,.qty,.name')) row.dataset.manualCost = ''
    // A quote edit affects valuation only, never the purchase amount or basis.
    if (!el.matches('.price') || (!previousRecord() && !state.editing)) autoCost(row)
  }
  updateSums()
  saveDraft()
})

function previousRecord() {
  const date = $('#f-date').value
  return state.snaps.filter(s => s.date < date && s.date !== state.editing).at(-1)
}

function autoCost(row, initialize = false) {
  const gold = row.classList.contains('row-gold')
  const previous = previousRecord()
  const name = $('.name', row).value.trim()
  const base = gold ? previous?.gold?.find(r => r.name === name)
    : previous?.stocks?.find(r => r.symbol === name.toUpperCase())
  const qty = Number($('.qty', row).value)
  const oldQty = (gold ? base?.chi : base?.qty) || 0
  const cost = $('.cost', row)
  const paid = $('.paid', row)
  const buying = !!previous && qty > oldQty
  paid.disabled = !buying
  paid.closest('label').classList.toggle('hidden', !buying)
  cost.readOnly = buying && !!paid.value
  if (!buying) {
    if (!initialize && !row.dataset.manualCost) {
      cost.value = fmtMoneyInput(base?.cost || base?.price || (!previous ? parseMoney($('.price', row).value) : 0))
    }
    return
  }

  // Preserve a historical cost on edit. A new purchase must never inherit the
  // preceding average as its purchase price simply because the quantity grew.
  if (paid.value) {
    const oldCapital = oldQty * (base?.cost || base?.price || 0)
    cost.value = fmtMoneyInput(Math.round((oldCapital + parseMoney(paid.value)) / qty))
  } else if (!row.dataset.manualCost && !initialize) {
    cost.value = ''
  }
  const estimate = estimatedPurchase(qty, parseMoney(cost.value), oldQty, base?.cost)
  paid.placeholder = estimate ? 'Ước tính ' + vnd(estimate) : 'Nhập tổng tiền mua'
  paid.required = !estimate
}

$$('[data-add]').forEach((b) => (b.onclick = () => $('input', addRow(b.dataset.add)).focus()))

function priceCost(r) {
  const price = parseMoney($('.price', r).value)
  const input = $('.paid', r)
  const paid = input.disabled ? 0 : parseMoney(input.value)
  return { ...(paid ? { paid } : {}), price, cost: parseMoney($('.cost', r).value) || (input.disabled ? price : 0) }
}

function readForm() {
  const rows = (kind) => $$('#rows-' + kind + ' .row')
  const s = {
    date: $('#f-date').value,
    note: $('#f-note').value.trim(),
    cash: rows('cash').map((r) => ({ name: $('.name', r).value.trim(), amount: parseMoney($('.amount', r).value) }))
      .filter((r) => r.name || r.amount),
    gold: rows('gold').map((r) => ({ name: $('.name', r).value.trim(), chi: Number($('.chi', r).value) || 0, ...priceCost(r) }))
      .filter((r) => r.name || r.chi),
    stocks: rows('stocks').map((r) => ({ symbol: $('.name', r).value.trim().toUpperCase(), qty: Number($('.qty', r).value) || 0, ...priceCost(r) }))
      .filter((r) => r.symbol || r.qty),
  }
  const incomes = $$('#income .row').filter(r => $('.amount', r).value !== '').map(r => ({
    name: $('.name', r).value.trim(), amount: parseMoney($('.amount', r).value),
  }))
  const notes = $$('#expenses .row').map(r => ({
    date: $('input[type=date]', r).value, text: $('.description', r).value.trim(),
    amount: parseMoney($('.amount', r).value), unusual: r.dataset.kind !== 'regular',
  })).filter(n => n.text || n.amount)
  if (incomes.length || notes.length)
    s.flow = { month: $('#period').value || s.date.slice(0, 7), incomes, notes }
  s.totals = computeTotals(s)
  return s
}

function updateSums() {
  for (const kind of ['gold', 'stocks']) {
    $$('#rows-' + kind + ' .row').forEach((r) => {
      const q = Number($('.qty', r).value) || 0
      const { price, cost } = priceCost(r)
      const g = q * (price - cost)
      $('.row-val', r).innerHTML = q && price
        ? `= ${compact(q * price)}${g ? `<span class="gain ${g > 0 ? 'up' : 'down'}">${g > 0 ? 'lãi' : 'lỗ'} ${compact(Math.abs(g))}</span>` : ''}`
        : ''
    })
  }
  const record = readForm()
  const t = record.totals
  previewFlow(record)
  showAccountChanges(previousRecord(),record)
  for (const c of CATS) $('#sum-' + c.key).textContent = t[c.key] ? vnd(t[c.key]) : ''
  $('#sum-total').textContent = vnd(t.total)
  const prior = state.snaps.filter(s => s.date !== state.editing && s.date.slice(0,7) < record.date.slice(0,7)).at(-1)
  $('#entry-diff').innerHTML = prior ? changeMoney(t.total - computeTotals(prior).total) + ' so với ' + fmtDate(prior.date) : ''
}

function checkDate() {
  const d = $('#f-date').value
  const exists = state.snaps.some((s) => s.date === d)
  $('#date-warn').classList.toggle('hidden', !exists || d === state.editing)
}

function fillForm(snap, date) {
  deletedRows.length = 0
  $('#undo-area').classList.add('hidden')
  for (const k of ['cash', 'gold', 'stocks']) $('#rows-' + k).innerHTML = ''
  $('#f-date').value = date
  const flow = state.editing ? snap?.flow : null
  $('#period').value = flow?.month || date.slice(0, 7)
  $('#income').replaceChildren()
  $('#expenses').replaceChildren()
  for (const source of flow?.incomes?.length ? flow.incomes : [{}]) addIncome(source)
  for (const note of flow?.notes || []) addExpense(note)
  $('#f-note').value = state.editing ? snap?.note || '' : ''
  if (snap) {
    ;(snap.cash || []).forEach((r) => addRow('cash', r))
    ;(snap.gold || []).forEach((r) => addRow('gold', r))
    ;(snap.stocks || []).forEach((r) => addRow('stocks', r))
  }
  if (!$('#rows-cash').children.length) { addRow('cash', { name: 'Ngân hàng' }) }
  if (!$('#rows-gold').children.length) addRow('gold', { name: 'SJC' })
  if (!$('#rows-stocks').children.length) addRow('stocks')
  $('#legacy-note').classList.toggle('hidden', !$('#f-note').value)
  $$('.group.collapsed .collapse').forEach(toggle => toggle.click())
  $('#entry-title').textContent = state.editing ? `Sửa ghi nhận ${fmtDate(state.editing)}` : 'Ghi nhận mới'
  checkDate()
  updateSums()
}

function resetForm() {
  state.editing = null
  fillForm(state.snaps.at(-1), today())
}
$('#btn-reset').onclick = () => {
  if (!mayReplaceDraft()) return
  clearDraft()
  resetForm()
}

function editRecord(date) {
  if (draftDirty && state.editing === date) return goto('entry')
  if (!mayReplaceDraft()) return
  clearDraft()
  state.editing = date
  fillForm(state.snaps.find(s => s.date === date),date)
  goto('entry')
}

$('#entry-form').onsubmit = async (e) => {
  e.preventDefault()
  const s = readForm()
  if (!s.date) return toast('Chọn ngày ghi nhận')
  if (!s.totals.total && !s.flow) return toast('Chưa nhập số liệu nào')
  const replacing = state.snaps.some(r => r.date === s.date)
  const moving = state.editing && state.editing !== s.date
  if (replacing || moving) {
    const text = [
      replacing && `Ghi đè số dư, thu nhập và ghi chú ngày ${fmtDate(s.date)}?`,
      moving && `Bản cũ ngày ${fmtDate(state.editing)} sẽ được chuyển sang ${fmtDate(s.date)}.`,
    ].filter(Boolean).join('\n')
    if (!confirm(text)) return
  }
  const btn = $('#btn-save')
  const owner = uid(), originalDate = state.editing
  btn.disabled = true
  $('#entry-form').inert = true
  try {
    await saveSnapshot(owner, s)
    // Changing the date while editing moves the record
    if (moving) await deleteSnapshot(owner, originalDate)
    if (owner !== uid()) return
    clearDraft()
    toast('Đã lưu ✓')
    await reload()
    if (owner !== uid()) return
    resetForm()
    goto('overview')
  } catch (err) {
    console.error(err)
    toast('Lỗi khi lưu: ' + (err.code || err.message))
  } finally {
    btn.disabled = false
    syncPrivacy()
  }
}

// ---------- History ----------
function renderHistory() {
  const rows = [...state.snaps].reverse()
  if (!rows.length) {
    $('#history-body').innerHTML = '<tr><td colspan="9" class="muted" style="text-align:center;padding:32px">Chưa có ghi nhận nào</td></tr>'
    return
  }
  $('#history-body').innerHTML = rows.map((s, i) => {
    const t = computeTotals(s)
    const prev = rows[i + 1] && computeTotals(rows[i + 1])
    const dash = '<span class="muted">—</span>'
    let change = dash, saved = dash, market = dash
    if (prev) {
      const diff = t.total - prev.total
      const f = flowBetween(prev, t)
      change = `<span class="${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '▲' : '▼'} ${compact(Math.abs(diff))}</span>`
      saved = `<span class="sub">${signed(f.saved)}</span>`
      market = `<span class="sub">${signed(f.market)}</span>`
    }
    return `<tr>
      <td>${fmtDate(s.date)}${(s.flow?.notes || []).map(n => `<span class="note">${escapeHtml(n.text)} · ${vnd(n.amount)}</span>`).join('')}${s.note ? `<span class="note" title="${escapeHtml(s.note)}">${escapeHtml(s.note)}</span>` : ''}</td>
      <td class="num">${vnd(t.cash)}</td>
      <td class="num">${vnd(t.gold)}</td>
      <td class="num">${vnd(t.stocks)}</td>
      <td class="num total">${vnd(t.total)}</td>
      <td class="num">${change}</td>
      <td class="num">${saved}</td>
      <td class="num">${market}</td>
      <td><div class="row-actions">
        <button class="icon-btn" data-edit="${s.date}" title="Sửa">✎</button>
        <button class="icon-btn" data-del="${s.date}" title="Xoá">🗑</button>
      </div></td>
    </tr>`
  }).join('')
  $$('[data-edit]').forEach((b) => (b.onclick = () => {
    editRecord(b.dataset.edit)
  }))
  $$('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!confirm(`Xoá ghi nhận ngày ${fmtDate(b.dataset.del)}?`)) return
    await deleteSnapshot(uid(), b.dataset.del)
    toast('Đã xoá')
    await reload()
  }))
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

$('#btn-export').onclick = () => {
  const data = state.snaps.map(({ updatedAt, id, ...s }) => s)
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `saving-record-${today()}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

async function importSnapshots(data, ask = true) {
  if (!Array.isArray(data) || !data.every((s) => /^\d{4}-\d{2}-\d{2}$/.test(s?.date))) throw new Error('Sai định dạng')
  if (ask && state.snaps.length && !confirm(`Nhập ${data.length} ghi nhận? Ngày trùng sẽ bị ghi đè.`)) return
  for (const s of data) await saveSnapshot(uid(), { ...s, totals: computeTotals(s) })
  toast(`Đã nhập ${data.length} ghi nhận`)
  await reload()
  if (!draftDirty) resetForm()
}

$$('.f-import').forEach((input) => (input.onchange = async (e) => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  try {
    await importSnapshots(JSON.parse(await file.text()))
  } catch (err) {
    toast('Nhập thất bại: ' + err.message)
  }
}))

$('#btn-sample').onclick = () => importSnapshots(sampleSnapshots(), false)

// ---------- Dòng tiền ----------
function addIncome(source = {}) {
  const row = $('#tpl-cash').content.firstElementChild.cloneNode(true)
  $('.name', row).placeholder = 'Nguồn thu (lương, thưởng…)'
  $('.name', row).value = source.name || ''
  $('.amount', row).value = source.amount === 0 ? '0' : fmtMoneyInput(source.amount)
  bindDelete(row)
  $('#income').append(row)
  return row
}

function validateExpense(row) {
  if (row.dataset.kind === 'regular') return
  const description = $('.description',row), amount = $('.amount',row)
  description.setCustomValidity(amount.value && !description.value.trim() ? 'Nhập lý do chi.' : '')
  amount.required = !!description.value.trim()
}

function addExpense(note = {}) {
  const row = document.createElement('div')
  row.className = 'row expense'
  row.innerHTML = `<input type="date" aria-label="Ngày chi">
    <input class="description" aria-label="Lý do chi" placeholder="Lý do chi, ví dụ sửa xe">
    <input class="money amount" inputmode="numeric" placeholder="Số tiền">
    <button type="button" class="icon-btn del" title="Xoá ghi chú">×</button>`
  $('input[type=date]', row).value = note.date || $('#f-date').value
  $('.description', row).value = note.text || ''
  $('.amount', row).value = fmtMoneyInput(note.amount)
  if (note.unusual === false) {
    row.dataset.kind = 'regular'
    row.insertAdjacentHTML('beforeend', '<span class="legacy">Ghi chú cũ · Chi thông thường</span>')
  }
  $('.amount',row).setAttribute('aria-label','Số tiền chi')
  row.addEventListener('input', () => validateExpense(row))
  bindDelete(row)
  $('#expenses').append(row)
  return row
}
$('#add-income').onclick = () => $('.name', addIncome()).focus()
$('#add-expense').onclick = () => $('.description', addExpense()).focus()
$('#entry-form').addEventListener('click', event => {
  if (event.target.closest('[data-add],#add-income,#add-expense')) {
    updateSums()
    saveDraft()
  }
})

const moneyOrBlank = n => n == null ? '—' : vnd(n)
const rate = r => r.income && r.saved != null ? 100 * r.saved / r.income : null
const percent = n => n == null ? '—' : n.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%'
function metricCell([label, value, key]) {
  if (!key) return `<div class="label">${label}<strong>${value}</strong></div>`
  return `<button type="button" class="label metric-link" data-chart="${key}" title="Xem biểu đồ ${label.toLowerCase()}">
    ${label}<span aria-hidden="true">↗</span><strong>${value}</strong></button>`
}

function metrics(r, interactive = true) {
  return '<div class="metrics">' + [
    ['Thu nhập', moneyOrBlank(r.income), interactive && 'income'],
    ['Chi tiêu', moneyOrBlank(r.spent), interactive && 'spent'],
    ['Tiết kiệm', moneyOrBlank(r.saved), interactive && 'saved'],
    ['Tỷ lệ tiết kiệm', percent(rate(r)), interactive && 'rate'],
  ].map(metricCell).join('') + '</div>'
}
const extraSpent = r => sum(r.notes, n => n.unusual ? n.amount : 0)
function purchaseHint(r) {
  if (r.missingPurchase) return 'Thiếu tiền thực trả hoặc giá vốn. Chưa thể tính chi tiêu.'
  if (r.quantityFell) return 'Số lượng tài sản giảm. Nếu tiền bán nằm trong số dư, chi tiêu có thể bị tính thấp.'
  return r.estimated ? 'Tiền mua được ước tính từ chênh lệch giá vốn. Nhập tiền thực trả để có số chính xác.' : ''
}

function breakdown(r) {
  const extra = extraSpent(r)
  let text = 'Ngoài kế hoạch ' + vnd(extra)
  if (r.spent != null) text += r.spent < 0 ? ' · Chi tiêu âm, hãy kiểm tra số dư và nguồn thu.'
    : extra > r.spent ? ' · Khoản ngoài kế hoạch vượt tổng chi tiêu.'
    : ' · Chi còn lại ' + vnd(r.spent - extra)
  return text
}

function previewFlow(s) {
  const previous = previousRecord()
  const r = interval(previous, s)
  $('#opening').textContent = previous
    ? `Số dư ngày ${fmtDate(previous.date)} · ${vnd(r.opening)}`
    : 'Cần số dư của lần ghi trước để tính chi tiêu và tiết kiệm.'
  $('#sum-income').textContent = moneyOrBlank(r.income)
  $('#sum-extra').textContent = vnd(extraSpent(r))
  $('#preview').innerHTML = metrics(r, false) +
    `<p class="hint">Mua tài sản ${previous ? moneyOrBlank(r.bought) : '—'} · Vốn vàng ${vnd(s.totals.goldCost)} · Lãi/lỗ vàng ${vnd(s.totals.gold - s.totals.goldCost)}</p>
     <p class="hint">${breakdown(r)}</p>
     <p class="hint">${previous ? purchaseHint({...r, missingPurchase:r.bought == null}) : ''}</p>`
}

let savingMode = 'monthly', flowRange = 12, flowYear = null
let byRecord = false
function focusFlowChart(key) {
  const card = document.getElementById('plot-' + key)
  const target = card || $('#flow-info')
  target.tabIndex = -1
  target.focus({preventScroll:true})
  target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'})
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-chart]')
  if (!button) return
  const key = button.dataset.chart
  if (button.closest('#tab-analysis')) flowYear = Number($('#analysis-year').value)
  if (button.closest('#tab-overview')) {
    flowYear = null
    flowRange = 12
  }
  byRecord = false
  if (key === 'rate' || key === 'saved') savingMode = key === 'rate' ? 'rate' : 'monthly'
  $$('dialog[open]').forEach(d => d.close())
  // Let a fullscreen chart return its canvas before rebuilding the chart cards.
  requestAnimationFrame(() => {
    if ($('#tab-flow').classList.contains('active')) renderFlow()
    else goto('flow')
    focusFlowChart(key === 'rate' ? 'saved' : key)
  })
})
const flowCharts = []
const flowColors = { income:'#17966f', spent:'#df6472', saved:'#547ee0' }
const sheet = $('#flow-sheet')
$('button',sheet).onclick = () => sheet.close()
sheet.onclick = e => {
  const rect = sheet.getBoundingClientRect()
  if (e.target === sheet && (e.clientY < rect.top || e.clientY > rect.bottom || e.clientX < rect.left || e.clientX > rect.right)) sheet.close()
}
$$('#flow-range button').forEach(b => b.onclick = () => {
  flowRange = +b.dataset.period
  flowYear = null
  renderFlow()
})
for (const [id, step] of [['year-back',-1], ['flow-year',0], ['year-forward',1]]) {
  $('#' + id).onclick = () => {
    flowYear = Number($('#flow-year').textContent) + step
    renderFlow()
  }
}

function flowDelta(value, before, isRate = false, record = false) {
  const comparison = record ? 'lần ghi trước' : 'tháng trước'
  if (value == null || before == null) return 'Chưa đủ dữ liệu so sánh'
  const diff = value - before
  if (!diff) return 'Bằng ' + comparison
  const sign = diff > 0 ? '+' : '−'
  const amount = isRate ? precisePct(Math.abs(diff)).replace('%',' điểm %')
    : before ? precisePct(100 * Math.abs(diff / before)) : vnd(Math.abs(diff))
  return sign + amount + ' so với ' + comparison
}

function monthDetails(r, prev) {
  const delta = flowDelta(r.spent, prev?.spent, false, !!r.date)
  return `${metrics(r)}
    <p class="flow-breakdown">${breakdown(r)}</p><p class="hint">${purchaseHint(r)}</p>
    <p class="hint">Chi tiêu · ${delta}</p>
    ${r.records.map(s => `<div class="flow-record">
      <div><button class="btn btn-ghost btn-sm" data-record="${escapeHtml(s.date)}">Sửa ${fmtDate(s.date)}</button>
      ${(s.flow.incomes || []).map(i => escapeHtml(i.name || 'Thu nhập') + ' ' + vnd(i.amount)).join(' · ')}</div>
      ${(s.flow.notes || []).map(n => `<div class="ranked-note"><span>${n.date ? escapeHtml(fmtDate(n.date)) : ''}</span>
      <b>${escapeHtml(n.text || 'Khoản chi')}${n.unusual ? '' : ' (thông thường)'}</b><span>${vnd(n.amount)}</span></div>`).join('')}</div>`).join('')}
    ${r.notes.length ? '' : '<p class="hint">Chưa có ghi chú chi tiêu.</p>'}`
}

function editFlowRecord(event) {
  const button = event.target.closest('[data-record]')
  if (!button) return
  sheet.close()
  document.querySelector('.chart-dialog')?.close()
  editRecord(button.dataset.record)
}
$('#flow-details').onclick = editFlowRecord
$('#sheet-content').onclick = editFlowRecord

const pointLabel = r => r.date ? fmtDate(r.date) : monthLabel(r.month)

function flowStats(rows, values, format, isRate, previous) {
  const stats = seriesStats(values)
  if (!stats) return '<p class="hint">Chưa đủ dữ liệu trong kỳ.</p>'
  const {latest, mean, maximum, peak} = stats
  return `<div class="flow-readout">
    <div><span>${pointLabel(rows[latest])}</span><strong>${format(values[latest])}</strong></div>
    <span>${flowDelta(values[latest], latest ? values[latest-1] : previous, isRate, !!rows[latest].date)}</span></div>
    <div class="flow-averages">
      <span>Trung bình <b>${format(mean)}</b></span>
      <span>Cao nhất · ${pointLabel(rows[peak])} <b>${format(maximum)}</b></span>
    </div>`
}

// Older snapshots contain balances and acquisition costs but no income.
// Keep their capital changes separate from months with confirmed cash flow.
function showBalanceHistory(history) {
  const {snapshots, intervals} = history
  const last = computeTotals(snapshots.at(-1))
  const growth = intervals.length ? sum(intervals, r => r.change) : null
  $('#flow-summary').innerHTML = moneyStats([
    ['Số dư cuối kỳ', vnd(last.cash)], ['Vốn vàng', vnd(last.goldCost)],
    ['Vốn cổ phiếu', vnd(last.stocksCost)], ['Thay đổi vốn', moneyOrBlank(growth)],
  ])
  $('#flow-info').textContent = intervals.length
    ? 'Đang hiển thị số dư và thay đổi vốn. Bổ sung thu nhập ở từng kỳ bên dưới để tính chi tiêu và tỷ lệ tiết kiệm.'
    : 'Đây là mốc số dư đầu tiên. Cần thêm một lần ghi nhận và thu nhập để tính chi tiêu.'
  if (!window.Chart) return
  function chart(title, description) {
    const card = document.createElement('section')
    card.className = 'card flow-plot'
    card.innerHTML = `<div class="card-head"><h3>${title}</h3></div>
      <p class="hint">${description}</p><div class="chart-box"><canvas aria-label="${title}"></canvas></div>`
    $('#flow-charts').append(card)
    chartZoom($('.chart-box',card))
    $('.card-head',card).append($('.zoom-chart',card))
    return $('canvas',card)
  }
  if (intervals.length) {
    const values = intervals.map(r => r.change)
    const options = baseOptions()
    options.scales.y.beginAtZero = true
    options.layout = {padding:{top:28,bottom:16}}
    options.plugins.tooltip.callbacks = {
      title: items => {
        const r = intervals[items[0].dataIndex]
        return fmtDate(r.previous.date) + ' – ' + fmtDate(r.snapshot.date)
      },
      label: c => 'Thay đổi vốn · ' + vnd(c.raw),
    }
    options.onClick = (_,hits) => {
      if (!hits.length || document.documentElement.classList.contains('private')) return
      const r = intervals[hits[0].index]
      $('#sheet-title').textContent = fmtDate(r.previous.date) + ' – ' + fmtDate(r.snapshot.date)
      $('#sheet-content').innerHTML = balanceDetail(r)
      sheet.showModal()
    }
    flowCharts.push(new Chart(chart('Thay đổi vốn từng kỳ',
      'Chênh lệch số dư và giá vốn đầu tư giữa hai lần ghi, không tính biến động giá thị trường. Chạm vào cột để bổ sung thu nhập.'), {
      type:'bar', options,
      data:{ labels:intervals.map(r => fmtDate(r.snapshot.date)), datasets:[{
        label:'Thay đổi vốn', data:values, backgroundColor:values.map(v => v < 0 ? flowColors.spent : flowColors.saved),
        maxBarThickness:58, borderRadius:5,
      }] },
      plugins:[flowAnnotations(values, compact, cssVar('--text'), cssVar('--muted'))],
    }))
  }
  if (snapshots.some(s => s.gold?.some(g => g.chi))) {
    flowCharts.push(goldTrendChart(chart('Vàng đang nắm giữ','Vốn và giá trị theo từng lần ghi nhận.'), snapshots))
  }
}

function balanceDetail({snapshot, previous, change}) {
  return `<div class="flow-record">
    <p>Số dư ${fmtDate(previous.date)} · ${vnd(computeTotals(previous).cash)}</p>
    <p>Số dư ${fmtDate(snapshot.date)} · ${vnd(computeTotals(snapshot).cash)}</p>
    <p>Thay đổi vốn · ${changeMoney(change)}</p>
    <button class="btn btn-primary btn-sm" data-record="${escapeHtml(snapshot.date)}">Bổ sung thu nhập</button>
    <p class="hint">Nếu ghi nhận đầu tháng, chọn tháng dòng tiền tương ứng trước khi lưu.</p>
  </div>`
}

function renderFlow() {
  for (const chart of flowCharts.splice(0)) chart.destroy()
  $('#flow-charts').replaceChildren()
  const all = monthly(state.snaps)
  const periods = state.snaps.map(periodOf).filter(m => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)).sort()
  const last = periods.at(-1) || today().slice(0,7)
  const first = periods[0] || last
  const year = flowYear || Number(last.slice(0,4))
  $('#flow-year').textContent = year
  $('#flow-year').setAttribute('aria-pressed', String(!!flowYear))
  $('#year-back').disabled = year <= Number(first.slice(0,4))
  $('#year-forward').disabled = year >= Number(last.slice(0,4))
  $$('#flow-range button').forEach(b => {
    const active = !flowYear && Number(b.dataset.period) === flowRange
    b.classList.toggle('active', active)
    b.setAttribute('aria-pressed',String(active))
  })
  const rows = calendarRows(all, first, last, flowRange, flowYear)
  const previous = all.find(r => monthsBetween(r.month + '-01',rows[0].month + '-01') === 1)
  const priorMonth = i => i ? rows[i-1] : previous
  const recorded = rows.filter(r => r.records.length)
  const complete = rows.filter(r => r.spent != null)
  const total = key => complete.length ? sum(complete, r => r[key]) : null
  $('#flow-period').textContent = monthLabel(rows[0].month) + ' – ' + monthLabel(rows.at(-1).month)
  $('#flow-summary').innerHTML = metrics({ income: total('income'), spent: total('spent'), saved: total('saved') })
  $('#flow-info').textContent = recorded.length
    ? `Tổng của ${complete.length}/${rows.length} tháng đủ dữ liệu. Khoảng trống là tháng thiếu dữ liệu. Chạm vào biểu đồ để xem ghi chú.`
    : 'Chưa có dòng tiền trong kỳ. Bạn có thể bổ sung thu nhập cho ghi nhận cũ trong Lịch sử.'
  const notice = purchaseHint({
    estimated: recorded.some(r => r.estimated),
    quantityFell: recorded.some(r => r.quantityFell),
    missingPurchase: recorded.some(r => r.missingPurchase),
  })
  if (notice) $('#flow-info').textContent += ' ' + notice
  $('#flow-details').innerHTML = rows.map((r,i) => r.records.length ? `
    <details><summary>${monthLabel(r.month)} · Chi ${moneyOrBlank(r.spent)} · Ngoài kế hoạch ${vnd(extraSpent(r))}</summary>
    ${monthDetails(r, priorMonth(i))}</details>` : '').reverse().join('') || '<p class="muted">Chưa có dòng tiền.</p>'
  const history = balanceHistory(state.snaps, rows[0].month, rows.at(-1).month)
  const missing = history.intervals.filter(r => !r.snapshot.flow)
  if (missing.length) {
    const details = missing.reverse().map(r => `<details>
      <summary>${fmtDate(r.previous.date)} – ${fmtDate(r.snapshot.date)} · Chưa nhập thu nhập</summary>
      ${balanceDetail(r)}</details>`).join('')
    if (recorded.length) $('#flow-details').insertAdjacentHTML('beforeend',details)
    else $('#flow-details').innerHTML = details
  }
  const onlyBalances = !complete.length && history.snapshots.length && !recorded.some(r => r.income != null)
  if (onlyBalances) showBalanceHistory(history)
  if (!recorded.length && !history.snapshots.length) return
  if (!window.Chart) {
    $('#flow-info').textContent += ' Không tải được thư viện biểu đồ.'
    return
  }

  if (onlyBalances) return
  const points = byRecord ? recordFlows(state.snaps, rows[0].month, rows.at(-1).month) : rows
  plotFlow(points, byRecord ? null : previous)
}

function plotFlow(rows, previous) {
  const labels = rows.map(pointLabel)
  const series = (label, data, color) => ({ label, data, backgroundColor:color, borderColor:color,
    borderRadius:5, maxBarThickness:58, tension:.28, pointRadius:3, pointHoverRadius:5, borderWidth:0 })
  function plot(title, datasets, key, values, line = false) {
    const saving = key === 'saved'
    const isRate = saving && savingMode === 'rate'
    const format = isRate ? percent : vnd
    const before = saving && savingMode === 'sum' ? null : isRate && previous ? rate(previous) : previous?.[key]
    const card = document.createElement('div')
    card.className = 'card flow-plot'
    card.id = 'plot-' + (key || 'comparison')
    card.style.setProperty('--series-color', flowColors[key] || cssVar('--accent'))
    card.innerHTML = `<div class="card-head"><h3>${title}</h3></div>
      ${values ? flowStats(rows,values,format,isRate,before) : '<p class="hint">Chọn tên đường để ẩn hoặc hiện từng chỉ số.</p>'}
      <div class="chart-box"><canvas aria-label="${title}"></canvas></div>`
    $('#flow-charts').append(card)
    chartZoom($('.chart-box',card))
    $('.card-head',card).append($('.zoom-chart',card))
    const granularity = document.createElement('button')
    granularity.className = 'text-action granularity'
    granularity.textContent = byRecord ? 'Xem theo tháng' : 'Xem từng lần ghi'
    granularity.onclick = () => {
      byRecord = !byRecord
      renderFlow()
      focusFlowChart(key || 'comparison')
    }
    $('.zoom-chart',card).before(granularity)
    if (saving) {
      const controls = document.createElement('div')
      controls.className = 'seg saving-modes'
      for (const [mode,label] of [['monthly',byRecord ? 'Từng lần' : 'Theo tháng'],['sum','Lũy kế'],['rate','Tỷ lệ %']]) {
        const b = document.createElement('button')
        b.textContent = label
        b.classList.toggle('active', savingMode === mode)
        b.setAttribute('aria-pressed',String(savingMode === mode))
        b.onclick = () => {
          if (savingMode === mode) return
          const position = controls.getBoundingClientRect().top
          savingMode = mode
          renderFlow()
          const active = $('.saving-modes .active')
          active?.focus({preventScroll:true})
          if (active) window.scrollBy(0, active.parentElement.getBoundingClientRect().top - position)
        }
        controls.append(b)
      }
      $('.card-head',card).after(controls)
    }
    const options = baseOptions()
    if (isRate) options.scales.y.ticks.callback = percent
    options.scales.y.beginAtZero = true
    options.scales.x.offset = true
    options.scales.x.ticks.autoSkipPadding = 6
    options.scales.x.ticks.callback = (_,i) => !byRecord && rows.length <= 12 && rows[0].month.slice(0,4) === rows.at(-1).month.slice(0,4)
      ? 'T' + Number(rows[i].month.slice(5)) : labels[i]
    if (!line) {
      options.scales.x.stacked = options.scales.y.stacked = true
      options.layout = {padding:{top:28,bottom:values.some(v => v < 0) ? 22 : 0}}
    } else {
      datasets.forEach(d => { d.borderWidth = 2.5 })
    }
    if (saving && savingMode === 'sum') {
      datasets[0].fill = true
      datasets[0].backgroundColor = ({chart}) => {
        const area = chart.chartArea
        if (!area) return 'transparent'
        const fill = chart.ctx.createLinearGradient(0,area.top,0,area.bottom)
        fill.addColorStop(0,flowColors.saved+'55')
        fill.addColorStop(1,flowColors.saved+'04')
        return fill
      }
    }
    options.plugins.legend = { display: datasets.length > 1, position:'bottom',
      labels:{ color:cssVar('--text-2'), usePointStyle:true, boxWidth:8, boxHeight:8, font:{size:11} } }
    // Keep stack totals, labels and the average consistent when viewing a breakdown.
    if (key) options.plugins.legend.onClick = () => {}
    options.plugins.tooltip.callbacks = {
      title: items => labels[items[0].dataIndex],
      label: c => c.dataset.label + ' · ' + format(c.parsed.y),
      afterLabel: c => isRate ? '' : changeLabel(c),
      footer: items => {
        const i = items[0].dataIndex
        if (!values) return ''
        if (isRate) return flowDelta(values[i],i ? values[i-1] : before,true,byRecord)
        return datasets.length > 1 ? 'Tổng ' + format(values[i]) : ''
      },
    }
    options.onClick = (_,hits) => {
      if (!hits.length || document.documentElement.classList.contains('private')) return
      const i = hits[0].index, r = rows[i]
      if (!r?.records.length) return
      $('#sheet-title').textContent = 'Dòng tiền · ' + labels[i]
      $('#sheet-content').innerHTML = monthDetails(r,i ? rows[i-1] : previous)
      sheet.showModal()
      sheet.scrollTop = 0
    }
    const plugins = values ? [flowAnnotations(values, isRate ? percent : compact, cssVar('--text'), cssVar('--muted'))] : []
    flowCharts.push(new Chart($('canvas',card), {type:line ? 'line':'bar', data:{labels,datasets},options,plugins}))
  }
  const income = rows.map(r => r.income), spent = rows.map(r => r.spent), saved = rows.map(r => r.saved)
  plot('So sánh dòng tiền', [
    series('Thu nhập',income,flowColors.income),series('Chi tiêu',spent,flowColors.spent),series('Tiết kiệm',saved,flowColors.saved),
  ], null, null, true)
  const sources = rows.map(r => r.records.flatMap(s => s.flow.incomes || []))
  const sourceName = item => item.name || 'Thu nhập khác'
  const names = [...new Set(sources.flat().map(sourceName))]
  const greens = [flowColors.income,'#55be96','#66a6be','#879c46','#8772ca']
  plot('Thu nhập', names.map((name,i) => series(name,sources.map((items,index) =>
    rows[index].income == null ? null : sum(items,item => sourceName(item) === name ? item.amount : 0)
  ), greens[i % greens.length])), 'income', income)
  const extra = rows.map(r => r.spent == null ? null : Math.min(Math.max(0,r.spent),extraSpent(r)))
  plot('Chi tiêu', [
    series('Thông thường',rows.map((r,i) => r.spent == null ? null : r.spent - extra[i]),'#f5a299'),
    series('Ngoài kế hoạch',extra,'#d54758'),
  ], 'spent', spent)
  const values = savingValues(rows,savingMode)
  const colors = savingMode === 'monthly' ? values.map(v => v < 0 ? '#db5053' : flowColors.saved) : flowColors.saved
  const title = { monthly:'Tiết kiệm',sum:'Tiết kiệm lũy kế trong kỳ',rate:'Tỷ lệ tiết kiệm' }[savingMode]
  plot(title,[series(title,values,colors)],'saved',values,savingMode !== 'monthly')
}

function showGoldTrend(year) {
  const snapshots = state.snaps.filter(s => periodOf(s).slice(0,4) === year)
  const box = $('#gold-trend')
  box.hidden = !window.Chart || !snapshots.some(s => s.gold?.some(g => g.chi))
  if (!box.hidden) charts.gold = goldTrendChart($('#gold-chart'), snapshots)
}

function goldTrendChart(canvas, snapshots) {
  const totals = snapshots.map(computeTotals)
  const options = baseOptions()
  options.scales.y.beginAtZero = true
  options.plugins.legend = {display:true,labels:{color:cssVar('--text-2'), usePointStyle:true}}
  options.plugins.tooltip.callbacks = { afterLabel:changeLabel, label:c => c.dataset.label + ' · ' + vnd(c.parsed.y) }
  const line = (label,key,color) => ({label,data:totals.map(t => t[key]),borderColor:color,backgroundColor:color,tension:.28})
  return new Chart(canvas,{type:'line',options,data:{
    labels:snapshots.map(s => fmtDate(s.date)),
    datasets:[line('Vốn','goldCost','#4386df'),line('Giá thị trường','gold','#d99b22')],
  }})
}

// ---------- Phân tích ----------
const moneyStats = items => '<div class="metrics">' + items.map(metricCell).join('') + '</div>'
const changeMoney = n => `<span class="${n < 0 ? 'down' : 'up'}">${n > 0 ? '+' : ''}${vnd(n)}</span>`
const precisePct = n => n == null ? '—' : n.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + '%'
const monthName = month => 'Tháng ' + Number(month.slice(5, 7))

function amountControl(input, update) {
  input.closest('.field')?.querySelector('.amount-words')?.remove()
  input.oninput = () => {
    const offset = input.value.length - input.selectionStart
    input.value = input.value ? parseMoney(input.value).toLocaleString('vi-VN') : ''
    const cursor = Math.max(0, input.value.length - offset)
    input.setSelectionRange(cursor, cursor)
    update()
  }
}

function showMilestones(report) {
  const input = $('#monthly-plan')
  const first = state.snaps[0]
  const average = monthlyGrowth(first, report.end)
  input.placeholder = average == null ? 'Nhập mức tăng' : vnd(average)
  $('#plan-basis').textContent = `Tài sản ${vnd(report.closing.total)} ngày ${fmtDate(report.end.date)}. ` +
    (average == null ? 'Cần hai mốc cách nhau ít nhất nửa tháng để dự báo tự động.' :
      `Từ ${fmtDate(first.date)}, tài sản thay đổi trung bình ${vnd(average)}/tháng, gồm cả biến động giá. Xóa ô để dùng mức này.`)
  function update() {
    const amount = input.value ? parseMoney(input.value) : average
    const targets = milestones(report.closing.total, amount, state.settings.goal?.amount)
    const next = targets.find(t => t.remaining)
    const currentAge = Number(report.end.date.slice(0,4)) - birthYear.valueAsNumber
    const ageText = birthYear.validity.valid && currentAge >= 0 ? currentAge + ' tuổi' : ''
    const current = `<div class="target-row current"><div><b>${vnd(report.closing.total)}</b><span>${ageText}</span></div>
      <small>Ngày ${fmtDate(report.end.date)}</small></div>`
    const items = targets.map(({target, remaining, months}) => {
      const duration = [months >= 12 && Math.floor(months / 12) + ' năm', months % 12 && months % 12 + ' tháng'].filter(Boolean).join(' ')
      const eta = months === 0 ? 'Đã đạt' : months == null ? 'Cần mức tăng dương'
        : months > 1200 ? 'Hơn 100 năm' : `Sau ${duration} · ${forecastDate(report.end.date, months)}`
      const nextTarget = next?.target === target
      return `<div class="target-row ${!remaining ? 'reached' : nextTarget ? 'next' : ''}">
        <div><b>${compact(target)}</b><span>${eta}</span></div>
        ${nextTarget ? `<progress max="${target}" value="${Math.max(0, report.closing.total)}"></progress>
        <small>${precisePct(report.closing.total / target * 100)} · </small>` : ''}
        ${remaining ? `<small>Còn thiếu ${vnd(remaining)}</small>` : ''}
      </div>`
    })
    items.splice(next ? targets.indexOf(next) : items.length, 0, current)
    $('#milestones').innerHTML = items.join('')
  }
  amountControl(input, update)
  update()
}

function showLiving(report) {
  const selector = $('#living-month')
  const rows = report.rows.filter(r => r.spent != null)
  const selected = selector.value
  selector.replaceChildren(...rows.map(r => new Option(monthName(r.month), r.month)))
  selector.value = rows.find(r => r.month === selected)?.month || rows.at(-1)?.month || ''
  selector.hidden = !rows.length
  $('#heat-notes').replaceChildren()
  $('#heatmap').innerHTML = heatLevels(report.rows).map(({row,level},i) =>
    `<button class="heat-${level}" ${row ? 'data-month="'+(i+1)+'"' : 'disabled'}>T${i+1}<b>${row ? compact(row.spent) : '—'}</b></button>`).join('')
  $('#heat-key').textContent = 'So với chi trung bình năm · Xanh dưới 85% · Vàng 85–115% · Đỏ trên 115% · Xám chưa đủ dữ liệu.'
  $$('#heatmap [data-month]').forEach(b => b.onclick = () => {
    selector.selectedIndex = rows.findIndex(r => Number(r.month.slice(5)) === +b.dataset.month)
    update()
  })
  $('#living-box').hidden = !window.Chart || !rows.some(r => r.regular != null)
  if (!rows.length) {
    $('#living-summary').textContent = 'Chưa có tháng đủ dữ liệu. Vào Lịch sử, sửa ghi nhận cuối kỳ và nhập thu nhập cho tháng tương ứng.'
    return
  }
  function update() {
    const r = rows[selector.selectedIndex]
    $$('#heatmap [data-month]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.month === Number(r.month.slice(5)))))
    $('#heat-notes').innerHTML = '<b>' + monthName(r.month) + '</b> · ' + (r.notes.map(n =>
      escapeHtml(n.text || 'Khoản chi') + ' ' + vnd(n.amount)).join(' · ') || 'Chưa có ghi chú')
    $('#living-summary').innerHTML = moneyStats([
      ['Tổng chi', vnd(r.spent), 'spent'], ['Ngoài kế hoạch', vnd(r.extra)],
      ['Chi thường xuyên', moneyOrBlank(r.regular)], ['Thường xuyên / ngày', moneyOrBlank(r.daily)],
    ]) + (r.regular == null ? '<p class="warn">Chi tiêu âm hoặc tổng ghi chú vượt chi tiêu. Kiểm tra lại các khoản trong tháng.</p>' :
      '<p class="hint">Chi thường xuyên là tổng chi trừ các khoản ngoài kế hoạch đã ghi chú. Trung bình ngày tính theo số ngày của tháng.</p>')
  }
  selector.onchange = update
  update()
  if ($('#living-box').hidden) return
  const options = baseOptions()
  options.scales.y.beginAtZero = true
  options.plugins.legend.display = true
  options.plugins.legend.labels = { color: cssVar('--text-2'), usePointStyle: true }
  options.plugins.tooltip.callbacks = { afterLabel: changeLabel, label: c => c.dataset.label + ' · ' + vnd(c.parsed.y) }
  options.onClick = (_, hits) => {
    if (!hits.length) return
    selector.selectedIndex = hits[0].index
    update()
  }
  charts.living = new Chart($('#living-chart'), {
    type: 'bar', options, data: {
      labels: rows.map(r => monthName(r.month)),
      datasets: [
        { label: 'Chi thường xuyên', data: rows.map(r => r.regular), backgroundColor: cssVar('--accent'), borderRadius: 5, maxBarThickness: 50 },
        { label: 'Tổng chi', type: 'line', data: rows.map(r => r.spent), borderColor: '#dc8a36', backgroundColor: '#dc8a36', order: -1 },
      ],
    },
  })
}

function showGold(snapshot) {
  const g = goldPosition(snapshot)
  $('#gold-date').textContent = fmtDate(snapshot.date)
  $('#gold-simulator').hidden = !g.chi
  if (!g.chi) {
    $('#gold-summary').textContent = 'Chưa có vàng tại thời điểm này.'
    return
  }
  $('#gold-summary').innerHTML = moneyStats([
    ['Đang giữ', g.chi.toLocaleString('vi-VN') + ' chỉ'], ['Giá vốn TB / chỉ', vnd(g.average)],
    ['Giá ghi nhận TB / chỉ', vnd(g.price)], ['Tổng vốn', vnd(g.cost)],
    ['Giá trị', vnd(g.value)], ['Lãi/lỗ tạm tính', changeMoney(g.gain)],
    ['Hiệu suất', precisePct(g.performance)], ['Cần tăng để hòa vốn', g.gain > 0 ? 'Đang có lãi' : g.gain === 0 ? 'Đã hòa vốn' : precisePct(g.recovery)],
  ])
  const input = $('#gold-price')
  input.placeholder = vnd(g.price)
  function update() {
    const price = input.value ? parseMoney(input.value) : g.price
    const value = price * g.chi
    $('#gold-result').innerHTML = moneyStats([['Giá trị giả định', vnd(value)], ['Lãi/lỗ giả định', changeMoney(value - g.cost)]])
  }
  amountControl(input, update)
  update()
  const center = Math.max(3, Math.round(g.average / 1e6))
  $('#gold-scenarios').innerHTML = '<div class="label">Chọn giá mỗi chỉ để xem lãi/lỗ</div>' +
    Array.from({length: 6}, (_, i) => {
      const price = (center - 2 + i) * 1e6
      return `<button class="scenario" data-price="${price}"><span>${vnd(price)}</span>${changeMoney(price * g.chi - g.cost)}</button>`
    }).join('')
  $$('#gold-scenarios button').forEach(b => b.onclick = () => {
    input.value = fmtMoneyInput(Number(b.dataset.price))
    explainAmount(input)
    update()
  })
}

function showAnnual(r) {
  $('#report-period').textContent = fmtDate(r.start.date) + ' – ' + fmtDate(r.end.date)
  const delta = value => r.hasBaseline ? changeMoney(value) : '—'
  $('#annual-summary').innerHTML = moneyStats([
    ['Thu nhập', moneyOrBlank(r.income), 'income'], ['Chi tiêu', moneyOrBlank(r.spent), 'spent'], ['Tiết kiệm', moneyOrBlank(r.saved), 'saved'],
    [r.goldEstimated ? 'Mua vàng (ước tính)' : 'Mua vàng', r.hasBaseline ? moneyOrBlank(r.goldBought) : '—'],
    ['Tài sản cuối kỳ', vnd(r.closing.total)], ['Thay đổi tài sản', delta(r.growth)],
    ['Thay đổi lãi/lỗ chưa chốt', delta(r.market)],
  ]) + `<p class="hint">Thu nhập có dữ liệu ${r.incomeMonths}/12 tháng. Chi tiêu và tiết kiệm tính trên ${r.completeMonths}/12 tháng đủ dữ liệu.
    Thay đổi tài sản và lãi/lỗ tính giữa hai mốc trên. Tiền mua vàng tính theo tiền thực trả hoặc chênh lệch giá vốn khi mua thêm.</p>`
  const peak = (row, key) => row ? monthName(row.month) + ' · ' + vnd(row[key]) : '—'
  const reasons = r.topSpending?.notes || []
  $('#annual-highlights').innerHTML = moneyStats([
    ['Thu nhập cao nhất', peak(r.topIncome, 'income')], ['Chi nhiều nhất', peak(r.topSpending, 'spent')],
  ]) + (r.topSpending ? '<p class="hint">Ghi chú tháng chi nhiều nhất · ' +
    (reasons.map(n => escapeHtml(n.text || 'Khoản chi') + ' ' + vnd(n.amount)).join(' · ') || 'Chưa có ghi chú') + '</p>' : '')
  $('#top-expenses').innerHTML = r.topNotes.map(n => `<div class="ranked-note">
    <span>${n.date ? escapeHtml(fmtDate(n.date)) : monthName(n.month)}</span>
    <b>${escapeHtml(n.text || 'Khoản chi')}</b><span>${vnd(n.amount)}</span></div>`).join('') ||
    '<p class="hint">Chưa có khoản ngoài kế hoạch nào trong năm.</p>'
}

function showGoldHistory(year) {
  const { points, purchases, quantity, amount } = goldHistory(state.snaps, year)
  const units = n => n.toLocaleString('vi-VN',{ maximumFractionDigits:6 }) + ' chỉ'
  const estimated = purchases.some(p => p.estimated)
  $('#purchase-year').textContent = year
  $('#purchase-stats').innerHTML = moneyStats([
    ['Mua thêm trong năm',units(quantity)],
    [estimated ? 'Tổng tiền (ước tính)' : 'Tổng tiền mua',moneyOrBlank(amount)],
    ['Đang giữ cuối kỳ',units(points.at(-1).chi)],
  ])
  $('#gold-method').textContent = 'Ngày hiển thị là ngày ghi nhận. Số dư đầu tiên làm mốc. Chỉ tính phần tăng của từng loại vàng giữa hai lần ghi.' +
    (estimated ? ' Giá ước tính dựa trên chênh lệch tổng giá vốn.' : '') +
    (amount == null ? ' Thiếu tiền mua hoặc giá vốn nên chưa thể cộng đủ tổng tiền.' : '')
  $('#gold-purchases').innerHTML = purchases.map(p => `
    <div class="purchase-item">
      <div><b>${escapeHtml(p.name || 'Vàng')} · +${units(p.chi)}</b><small>${fmtDate(p.date)}</small></div>
      <div><b>${moneyOrBlank(p.amount)}</b><small>${p.amount == null ? 'Chưa rõ giá mua' : vnd(p.amount / p.chi) + '/chỉ'}</small></div>
      <span class="purchase-tag">${p.amount == null ? 'Thiếu dữ liệu' : p.estimated ? 'Ước tính' : 'Đã ghi tiền mua'}</span>
    </div>`).join('') || '<p class="muted">Chưa ghi nhận lần mua thêm nào trong năm.</p>'
  const box = $('#gold-quantity')
  box.hidden = !window.Chart || !points.some(p => p.chi > 0)
  if (box.hidden) return
  const options = baseOptions()
  options.scales.y.beginAtZero = true
  options.scales.y.ticks.callback = units
  options.plugins.tooltip.callbacks = {label:c => units(c.parsed.y)}
  charts.quantity = new Chart($('canvas',box), {type:'line',options,data:{
    labels:points.map(p => fmtDate(p.date)),
    datasets:[{label:'Số chỉ đang giữ',data:points.map(p => p.chi),stepped:true,fill:true,
      borderColor:cssVar('--s2'), backgroundColor:cssVar('--s2')+'22',borderWidth:2,pointRadius:4}],
  }})
}

function renderAnalysis() {
  charts.quantity?.destroy()
  charts.quantity = null
  charts.gold?.destroy()
  charts.gold = null
  charts.living?.destroy()
  charts.living = null
  const selector = $('#analysis-year')
  const years = [...new Set(state.snaps.map(s => periodOf(s).slice(0, 4)))].sort().reverse()
  const current = selector.value
  selector.replaceChildren(...years.map(y => new Option(y, y)))
  if (years.includes(current)) selector.value = current
  selector.parentElement.hidden = !years.length
  $('#analysis-empty').classList.toggle('hidden', !!years.length)
  $('#analysis-content').hidden = !years.length
  if (!years.length) return
  const report = annualReport(state.snaps, selector.value)
  showAnnual(report)
  showMilestones(report)
  showLiving(report)
  showGold(report.end)
  showGoldTrend(selector.value)
  showGoldHistory(selector.value)
}
$('#analysis-year').onchange = () => {
  $('#monthly-plan').value = ''
  $('#gold-price').value = ''
  renderAnalysis()
}

// ---------- Navigation, privacy and chart controls ----------
function syncPrivacy() {
  const hidden = document.documentElement.classList.contains('private')
  $('#entry-form').inert = hidden || $('#btn-save').disabled
  $('#goal-form').inert = hidden
  const label = hidden ? 'Hiện số tiền' : 'Ẩn số tiền'
  $('#privacy').setAttribute('aria-pressed', String(hidden))
  $('#privacy').setAttribute('aria-label', label)
  $('#privacy').title = label
}
$('#privacy').onclick = () => {
  const hidden = document.documentElement.classList.toggle('private')
  try { localStorage.setItem('sr-private', hidden ? '1' : '0') } catch {}
  syncPrivacy()
}
syncPrivacy()

function chartZoom(box) {
  const button = document.createElement('button')
  button.className = 'zoom-chart icon-btn'
  button.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>'
  button.setAttribute('aria-label','Phóng to biểu đồ')
  const holder = document.createElement('div')
  holder.className = 'chart-frame'
  box.before(holder)
  holder.append(box, button)
  button.onclick = () => {
    const dialog = document.createElement('dialog')
    dialog.className = 'chart-dialog'
    dialog.innerHTML = '<div class="card-head"><h3></h3><button class="btn btn-ghost">Đóng</button></div>'
    $('h3',dialog).textContent = $('h3',holder.closest('.card')).textContent
    const chart = window.Chart?.getChart($('canvas',box))
    const restore = () => {
      holder.prepend(box)
      dialog.remove()
      chart?.resize()
      button.focus({preventScroll:true})
    }
    $('button',dialog).onclick = () => dialog.close()
    dialog.onclose = restore
    document.body.append(dialog)
    dialog.append(box)
    dialog.showModal()
    chart?.resize()
  }
}
$$('.chart-box').forEach(chartZoom)

for (const group of $$('#entry-form .group')) {
  const legend = $('legend',group)
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.className = 'collapse'
  toggle.setAttribute('aria-expanded','true')
  toggle.append(...legend.childNodes)
  legend.append(toggle)
  toggle.onclick = () => {
    const collapsed = group.classList.toggle('collapsed')
    toggle.setAttribute('aria-expanded', String(!collapsed))
  }
  group.addEventListener('invalid', () => {
    if (group.classList.contains('collapsed')) toggle.click()
  }, true)
}
function explainAmount(input) {
  const row = input.closest('.row') || input.closest('.field')
  if (!row) return
  let hint = $('.amount-words', row)
  if (!hint) {
    hint = document.createElement('div')
    hint.className = 'amount-words'
    hint.setAttribute('aria-live','polite')
    row.append(hint)
  }
  hint.textContent = moneyWords(parseMoney(input.value))
}
for (const event of ['input','focusin']) {
  document.addEventListener(event, e => {
    if (e.target.matches('input.money')) explainAmount(e.target)
  })
}

// ---------- Khởi động ----------
if (isGuest()) {
  showApp().then(hideLoading)
  preloadAuth()
} else {
  startAuth()
  // Mạng chậm: không bắt chờ mãi ở màn hình loading
  setTimeout(() => { if (!state.user && !isGuest()) { showLogin(); hideLoading() } }, 5000)
}
