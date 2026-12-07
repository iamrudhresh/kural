# Recordings

Drop one file per test case here, named after the case id in `../testset.json`:

    ta-02.wav      scores case ta-02
    hi-03.wav      scores case hi-03

`.wav` is safest (`.flac` and `.mp3` also work). Record at **16 kHz mono** —
that is what the harness tells Bhashini, and a mismatch costs accuracy.

Then:

    npm run accuracy -- --audio

Cases with no recording here are still scored on their reference sentence, and
the report says how many.

**Record on a real site if you can.** A quiet room measures the microphone;
a noisy site measures the product. Get consent before recording anyone.

Audio files are not committed — see `.gitignore`.
