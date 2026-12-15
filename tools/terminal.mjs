export function terminalTitle(name) {
  if (process.stdout.isTTY)
    process.stdout.write("\u001b]0;PAPER BAOBAB — " + name + "\u0007");
}
