# Large Human Model (LHM)

*"86 billion neurons. Zero GPUs. Pre-trained on childhood and too many books."*

An interactive recreation of Claude & Betty Shannon's 1951 letter-guessing experiment (*"Prediction and Entropy of Printed English"*). You act as the language model, predicting a hidden Project Gutenberg passage one character at a time while real-time Information Theory bounds update in the Bell Labs margin ledger.

## Running Locally

Serve the static files with any local HTTP server:

```powershell
python -m http.server 4173
```

Then open `http://localhost:4173` in your browser.

## Running Unit Tests

```powershell
npm test
```
