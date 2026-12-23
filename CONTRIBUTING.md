# Contributing

Bug reports and ideas are welcome as [issues](https://github.com/abhi123vj/mock-location/issues/new/choose). Report security problems and location leaks [privately](SECURITY.md).

## Change the code

1. Fork the repository and make a branch from `main`.
2. Load the `extension` folder in your browser, as described under [Development](README.md#development). There is no build step.
3. Add a test for what you change, and run `npm test`.
4. Open a pull request to `main`. GitHub runs the tests on it.

For anything large, open an issue first.

## What the project holds to

- **Say only what is true.** The popup reports what the tab really gets, and never more.
- **Fail safely.** When something is unknown or damaged, a site gets no location, never the real one.
- **Ask for little.** No new permissions, tracking or remote code. The tests check this.
- **Stay small.** No runtime dependencies beyond the bundled map.

Contributions are published under the [MIT license](LICENSE).
