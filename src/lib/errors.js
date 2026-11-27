export function micError(e) {
  if (e?.name === 'NotAllowedError') return 'Permissão negada. Libere o microfone/câmera no cadeado da barra de endereço.'
  if (e?.name === 'NotFoundError') return 'Nenhum dispositivo encontrado.'
  if (e?.name === 'NotReadableError') return 'O dispositivo está sendo usado por outro programa.'
  if (e?.name === 'OverconstrainedError') return 'Esse dispositivo não suporta essa configuração.'
  return e?.message || String(e)
}
