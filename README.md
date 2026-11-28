# Discord 2.0

**No ar:** https://discord-2-0-livid.vercel.app

Chamada de voz, câmera e compartilhamento de tela entre amigos, **sem servidor próprio**.

- O áudio e o vídeo vão **direto de um PC pro outro** (WebRTC, criptografado).
- O "aperto de mão" inicial usa relays públicos do Nostr, via [Trystero](https://github.com/dmotz/trystero).
- O site é só arquivo estático: dá pra hospedar de graça na Vercel ou no GitHub Pages.

## App Android (nativo)

**Baixar:** https://github.com/istrike-kf/discord-2.0/releases/latest/download/discord-2.0.apk
(celulares bem antigos, 32 bits: `discord-2.0-celular-antigo.apk` na mesma página de Releases)

Abra o link no celular, abra o arquivo baixado e toque em **Instalar**. Se você tinha a versão antiga (1.x, que era o site dentro de um app), desinstale ela antes.

O app fica em `mobile/` e é nativo: React Native com telas do Android e **WebRTC nativo** para voz, câmera (frontal/traseira) e **compartilhamento de tela**. Tem alto-falante/fone, notificação "Em chamada" com botão **Desligar**, e a chamada continua com a tela desligada.

Ele fala o mesmo protocolo do site (Trystero), então celular e PC ficam nos mesmos grupos, chats e chamadas:
- O Android não tem a criptografia do navegador (`crypto.subtle`), então o app usa uma versão em JavaScript puro (`mobile/src/lib/subtle.js`, com bibliotecas @noble) e calcula o PBKDF2 em Kotlin (`D2CryptoModule.kt`).
- Polyfills para o Hermes ficam em `mobile/src/polyfills.js`.

Cada push roda o GitHub Actions (`.github/workflows/android.yml`):
1. compila os APKs (um por tipo de processador);
2. abre o app num emulador Android 14 e testa contra o site de verdade: entrar pelo convite, ficar online, chat nos dois sentidos e chamada de voz;
3. só se passar, publica em **Releases**.

**Chave de assinatura:** a chave privada nunca fica no repositório. O workflow lê dos *Secrets* (Settings → Secrets and variables → Actions): `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD`. Sem eles o APK sai com uma chave de depuração: instala normal, mas cada versão nova exige desinstalar a anterior.

Compilar localmente: `cd mobile && npm install && cd android && ./gradlew assembleRelease`.

No iPhone, use o site no Safari → Compartilhar → "Adicionar à Tela de Início".

## Grupos

- **Criar grupo**: dá um nome e ele já vem com os canais de voz "Geral" e "Jogos".
- **Convidar**: o botão "Convidar amigos" copia um link. Quem abrir entra no grupo e ele fica salvo no navegador.
- **Canais**: dá pra criar e apagar canais de voz. Todo mundo que está online vê a mudança.
- **Presença**: mostra quem está online, em qual canal, quem está mutado e quem está "AO VIVO".
- **Privacidade**: o convite carrega uma chave secreta que criptografa a sinalização. Sem o link, ninguém entra.

## Rodar

```bash
npm install
npm run dev
```

Abra `http://localhost:5173` em duas abas ou dois PCs, entre com o **mesmo nome de sala** e pronto.
Microfone e tela só funcionam em `https://` ou `localhost`.

## O que dá pra configurar

**Voz e áudio**
- Escolher microfone e saída de áudio
- Volume do microfone (0–200%) com medidor
- Sensibilidade: sempre ligado, automática ou manual (noise gate)
- Redução de ruído, cancelamento de eco, ganho automático e isolamento de voz (quando o sistema suporta)
- Qualidade da voz (32–128 kbps)
- Testar o microfone ouvindo a própria voz
- Volume individual de cada pessoa, silenciar e ensurdecer

**Câmera** (começa desligada)
- Escolher câmera, resolução, fps, bitrate e espelhamento, com prévia

**Compartilhar tela**
- Tela inteira, janela ou aba. O navegador abre a lista e você escolhe qual.
- Resolução (720p, 1080p, 1440p ou original), fps (5–60), bitrate máximo
- Otimizar para movimento (jogos) ou nitidez (texto)
- Compartilhar ou não o áudio da tela
- Trocar o que está sendo compartilhado sem sair da chamada

## Limitações (por enquanto)

- **Mesh P2P**: cada pessoa manda o próprio stream pra cada uma das outras. Fica bom até umas 4–5 pessoas.
- **Áudio da tela**: o navegador só captura em aba (Chrome/Edge) e em tela inteira no Windows.
- **Lista de janelas**: no navegador, só ele pode mostrar a lista de telas e janelas. Uma lista própria do app exige empacotar com Electron.
- **Redes restritas**: sem um servidor TURN, umas 10–20% das conexões podem falhar.

## Estrutura

```
src/lib/call.js        sala, pessoas, streams e bitrate
src/lib/media.js       microfone (gain + noise gate), restrições de câmera/tela
public/gate-processor.js  noise gate rodando na thread de áudio
src/components/        Lobby, CallView, SettingsModal, ScreenOptions
```
