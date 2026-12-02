import { useEffect } from 'react'
import { createClient } from '@supabase/supabase-js'
import { APP_CONFIG } from './config.js'
import './styles/app.css'
import './styles/debt-modal.css'
import bodyHtml from './legacy/body.html?raw'

// 화면 구조(HTML)는 src/legacy/body.html, 기존 동작 코드(JS)는 src/legacy/*.js 에 있습니다.
// 페이지를 React 컴포넌트로 옮길 때마다 legacy 쪽 코드를 줄여 나가는 방식으로 이전합니다.
// src/legacy 안의 .js 파일을 문자열로 모두 읽어 둡니다. (파일이 빠져 있어도 빌드가 실패하지 않습니다.)
const legacyFiles = import.meta.glob('./legacy/*.js', { query: '?raw', import: 'default', eager: true })

// 실행 순서입니다. 순서가 중요합니다. 새 기능 파일을 만들면 이 목록에 파일 이름(.js 제외)을 추가하세요.
//  - 05: 01-main.js 의 동기화 함수를 덮어쓰므로 반드시 01 바로 다음
//  - 09: 08 보다 먼저 (월 선택 목록을 넓혀야 이번 달을 고를 수 있음)
//  - 16: 13 다음 (분류 직접 추가), 15: 14 다음 (표를 그릴 때마다 합계 갱신)
//  - 12: 금액 입력칸 적용 (모든 화면이 만들어진 뒤), 19: 엑셀 다운로드 (버튼을 붙이므로 가장 마지막)
const RUN_ORDER = [
  '01-main',
  '05-safe-sync',
  '06-session',
  '07-debt-edit',
  '09-date-range',
  '08-small-fixes',
  '11-login-fix',
  '13-personal',
  '16-personal-categories',
  '14-table-sort',
  '15-pivot-summary',
  '17-month-picker',
  '18-table-filter',
  '02-donut-tooltip',
  '03-asset-modal',
  '04-debt-modal',
  '12-money-input',
  '19-excel-export',
]

// 로고 경로를 GitHub Pages 주소(base)에 맞게 치환
const html = bodyHtml.replaceAll('__BASE__', import.meta.env.BASE_URL)

function runClassicScript(id, code) {
  const el = document.createElement('script')
  el.id = id
  el.textContent = code
  document.body.appendChild(el)
}

// 빠진 파일이 있으면 화면 아래에 어떤 파일인지 알려 줍니다.
function showMissingFiles(names) {
  const bar = document.createElement('div')
  bar.style.cssText =
    'position:fixed;left:12px;right:12px;bottom:12px;z-index:99999;background:#fff4ed;border:1px solid #f79009;color:#93370d;' +
    'border-radius:12px;padding:12px 14px;font-size:13px;line-height:1.6;box-shadow:0 8px 30px #0003'
  bar.textContent =
    '⚠ 일부 기능 파일을 찾지 못했습니다: ' + names.join(', ') +
    ' — GitHub의 src/legacy 폴더에 같은 이름의 파일이 있는지 확인해 주세요. (눌러서 닫기)'
  bar.addEventListener('click', () => bar.remove())
  document.body.appendChild(bar)
}

export default function App() {
  useEffect(() => {
    // 개발 모드(StrictMode/HMR)에서 두 번 실행되는 것을 방지
    if (window.__legacyBooted) return
    window.__legacyBooted = true

    window.supabase = { createClient }
    window.__APP_CONFIG__ = APP_CONFIG

    const missing = []
    RUN_ORDER.forEach((name) => {
      const code = legacyFiles['./legacy/' + name + '.js']
      if (code === undefined) { missing.push(name + '.js'); return }
      runClassicScript('legacy-' + name, code)
    })
    if (missing.length) showMissingFiles(missing)
  }, [])

  return <div style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />
}
