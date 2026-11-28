// Browser side of the end-to-end test: uses the real website and talks to the phone.
const { chromium } = require('playwright')
const fs = require('fs')
// The emulator sits behind a virtual NAT and cannot resolve Chrome's private
// mDNS addresses, so in this test Chrome shows its real IP. Real phones are fine.
const URL = process.env.SITE_URL || 'https://discord-2-0-livid.vercel.app/'
const out = (k, v) => fs.writeFileSync(`e2e-${k}.txt`, String(v))
;(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns', '--auto-select-desktop-capture-source=Entire screen'] })
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage()
  await p.goto(URL)
  await p.fill('input[placeholder="Como os outros vão te ver"]', 'Site')
  await p.fill('input[placeholder="Nome do grupo"]', 'Teste E2E')
  await p.click('button:has-text("Criar")')
  await p.waitForTimeout(800)
  const g = await p.evaluate(() => JSON.parse(localStorage.getItem('d2-groups-v1'))[0])
  const payload = Buffer.from(JSON.stringify({ i: g.id, s: g.secret, n: g.name, c: g.channels })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  out('invite', `https://discord-2-0-livid.vercel.app/#/convite/${payload}`)
  console.log('invite ready')

  const waitText = async (sel, re, secs) => {
    for (let i = 0; i < secs; i++) {
      const t = (await p.locator(sel).allTextContents()).join(' | ')
      if (re.test(t)) return t
      await p.waitForTimeout(1000)
    }
    return null
  }
  const online = await waitText('.member-row', /Robo/, 150)
  out('online', online ? 'ok' : 'fail')
  console.log('phone online:', online)
  const msg = await waitText('.msg-text', /oi_do_android/, 150)
  out('chat', msg ? 'ok' : 'fail')
  console.log('phone message:', msg)
  await p.fill('.composer textarea', 'resposta_do_site')
  await p.press('.composer textarea', 'Enter')
  const inVoice = await waitText('.voice-member', /Robo/, 400)
  console.log('phone in voice:', inVoice)
  await p.locator('.channel-link').filter({ hasText: /^Geral$/ }).first().click()
  const tiles = await waitText('.tile-name', /Robo/, 240)
  out('voice', tiles && inVoice ? 'ok' : 'fail')
  console.log('call tiles:', tiles)
  // share the screen so the phone can show it on stage / full screen
  try {
    await p.click('button[aria-label="Compartilhar tela"]')
    await p.click('text=Escolher o que compartilhar')
    console.log('site sharing screen')
  } catch (e) {
    console.log('could not share screen', e.message)
  }
  for (let i = 0; i < 180 && !fs.existsSync('e2e-phone-done.txt'); i++) await p.waitForTimeout(1000)
  await p.screenshot({ path: 'e2e-site.png' })
  out('done', 1)
  await b.close()
})().catch((e) => {
  console.error(e)
  out('done', 1)
  process.exit(1)
})
