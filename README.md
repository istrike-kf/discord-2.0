# Discord 2.0

Chamada de voz, câmera e compartilhamento de tela entre amigos, **sem servidor próprio**.

- O áudio e o vídeo vão **direto de um PC pro outro** (WebRTC, criptografado).
- O "aperto de mão" inicial usa relays públicos do Nostr, via [Trystero](https://github.com/dmotz/trystero).
- O site é só arquivo estático: dá pra hospedar de graça na Vercel ou no GitHub Pages.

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
