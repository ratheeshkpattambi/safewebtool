#!/bin/bash
# Set up the Apple Wallet certificate. Run on the owner's own computer.
#   bash scripts/wallet-certificate.sh request       makes the private key and Apple's request file
#   bash scripts/wallet-certificate.sh finish FILE   turns the .cer Apple gives you into our file
# The private key stays in ~/.safewebtool-wallet and goes to Netlify only. Never commit it.
set -euo pipefail
umask 077
home="$HOME/.safewebtool-wallet"
repo="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$home"
case "${1:-}" in
  request)
    [ -f "$home/key.pem" ] || openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$home/key.pem" 2>/dev/null
    openssl req -new -key "$home/key.pem" -subj "/CN=SafeWebTool Wallet" -out "$HOME/Desktop/wallet.certSigningRequest"
    echo "Upload this file to Apple: wallet.certSigningRequest, on your Desktop"
    ;;
  finish)
    openssl x509 -inform DER -in "$2" -outform DER -out "$home/pass.der"
    [ "$(openssl x509 -inform DER -in "$home/pass.der" -noout -pubkey)" = "$(openssl pkey -in "$home/key.pem" -pubout)" ] || { echo "This certificate was not made from your request file."; exit 1; }
    curl -fsS https://www.apple.com/certificateauthority/AppleWWDRCAG4.cer -o "$home/apple.der"
    openssl x509 -inform DER -in "$home/apple.der" -out "$home/apple.pem"
    openssl x509 -inform DER -in "$home/pass.der" -out "$home/pass.pem"
    openssl verify -partial_chain -CAfile "$home/apple.pem" "$home/pass.pem" >/dev/null || { echo "Not issued by Apple's G4 authority; tell Claude."; exit 1; }
    printf '{\n  "pass": "%s",\n  "apple": "%s"\n}\n' "$(openssl base64 -A -in "$home/pass.der")" "$(openssl base64 -A -in "$home/apple.der")" > "$repo/netlify/wallet-certificates.json"
    chmod 644 "$repo/netlify/wallet-certificates.json"
    openssl pkcs8 -topk8 -nocrypt -in "$home/key.pem" -outform DER | openssl base64 -A | pbcopy
    echo "Done. The private key is on your clipboard: paste it into Netlify as APPLE_PASS_KEY, and nowhere else."
    openssl x509 -in "$home/pass.pem" -noout -subject -enddate
    ;;
  *) sed -n 2,5p "$0"; exit 1 ;;
esac
