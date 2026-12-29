#!/bin/sh
# Abre o app sem terminal, no Linux com systemd. Uso: atalho.sh [abrir|encerrar|instalar]
pasta=$(dirname "$(readlink -f "$0")")
porta=${MAPA_PORTA:-8765}
servico=pesquisa-bibliografica-$porta
endereco=http://127.0.0.1:$porta/projetos.html

no_ar() { curl -sf --max-time 2 "$endereco" | grep -q "Literature Review"; }

avisa() {
  echo "$1" >&2
  command -v notify-send >/dev/null && notify-send -i "$pasta/pagina/icone.svg" "Literature Review" "$1"
}

liga() {
  no_ar && return
  systemd-run --user --quiet --collect --unit="$servico" --working-directory="$pasta" python3 -m mapa abrir --sem-navegador --porta "$porta" || return 1
  for _ in $(seq 60); do
    no_ar && return
    sleep 0.25
  done
  return 1
}

instala() {
  menu=${XDG_DATA_HOME:-$HOME/.local/share}/applications
  mesa=$(xdg-user-dir DESKTOP)
  mkdir -p "$menu"
  cat > "$menu/pesquisa-bibliografica.desktop" <<FIM
[Desktop Entry]
Type=Application
Name=Literature Review
Comment=Articles, readings and trends for your research
Exec="$pasta/atalho.sh" abrir
Icon=$pasta/pagina/icone.svg
Terminal=false
Categories=Office;
StartupWMClass=chrome-127.0.0.1__projetos.html-Default
Actions=encerrar;

[Desktop Action encerrar]
Name=Stop the program
Exec="$pasta/atalho.sh" encerrar
FIM
  install -m 755 "$menu/pesquisa-bibliografica.desktop" "$mesa/pesquisa-bibliografica.desktop"
  # sem isto, o GNOME pede para permitir a execucao no primeiro clique
  gio set "$mesa/pesquisa-bibliografica.desktop" metadata::trusted true
  echo "Shortcut created on the desktop and in the application menu."
}

case ${1:-abrir} in
  abrir)
    liga || { avisa "The program did not open. See why with: journalctl --user -u $servico"; exit 1; }
    if command -v google-chrome >/dev/null; then exec google-chrome --app="$endereco"; else exec xdg-open "$endereco"; fi ;;
  encerrar)
    if systemctl --user --quiet is-active "$servico"; then systemctl --user stop "$servico" && avisa "Program stopped."
    else avisa "Nothing to stop. If the program was opened in a terminal, use Ctrl+C there."; fi ;;
  instalar) instala ;;
  *) echo "Usage: $0 [abrir|encerrar|instalar]" >&2; exit 2 ;;
esac
