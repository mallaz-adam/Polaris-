# Polaris writing sound assets

Each bank is original synthesis made for Polaris. No third-party recording, sample library, or Typelo audio was used. The banks and their derivative review recordings are Polaris project assets. They carry no separate third-party license or public license grant.

| Bank | Origin | Source sample range |
| --- | --- | --- |
| manuscript.wav | Filtered contact noise with a soft, irregular paper grain and a small impact | 16-bit mono PCM at 48 kHz |
| hush.wav | Low, felted modes with a slow attack and almost no high contact noise | 16-bit mono PCM at 48 kHz |
| ivory.wav | Short, damped, inharmonic modes and filtered impact noise | 16-bit mono PCM at 48 kHz |
| amber.wav | Filtered paper grain with a muted wooden contact | 16-bit mono PCM at 48 kHz |

Rebuild with `python scripts/synthesize-writing-sound.py` from the repository root. The script uses seeded synthesis and the Python standard library. Every bank contains five variations per action, arranged as character, space, deletion and paragraph in 120 ms slots. The slot includes a silent tail. The sound itself is shorter.
