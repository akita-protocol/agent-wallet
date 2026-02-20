import qrcode from 'qrcode-terminal'

/** Render a QR code in the terminal. */
export function renderQr(data: string): void {
  qrcode.generate(data, { small: true }, (output: string) => {
    console.log()
    console.log(output)
  })
}
