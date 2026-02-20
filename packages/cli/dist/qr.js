import qrcode from 'qrcode-terminal';
/** Render a QR code in the terminal. */
export function renderQr(data) {
    qrcode.generate(data, { small: true }, (output) => {
        console.log();
        console.log(output);
    });
}
//# sourceMappingURL=qr.js.map