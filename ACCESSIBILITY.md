# Accessibility

We want people to be able to customize a card with a keyboard and read
the results without relying on colors or charts.

## Using the analyzer

- Open the [profile card generator](README.md#github-profile-card-generator)
  in a browser with JavaScript, SVG and native dialog support. Controls
  have labels and visible keyboard focus. The preview's alternative text
  updates when you change the settings, preview a username or import a report.
  Switch between English and Turkish with **EN** and **TR**. Lookup status
  and errors are announced in the selected language. Full scan cards keep
  English metric labels.
- SVG cards include a title and a text summary. When growth is enabled,
  the summary includes available weekly and monthly changes and their
  baseline dates.
- For plain text, use the [CLI](README.md#cli) with `--format text` on
  Linux, macOS or Windows. The [GitHub Action](docs/action.md#contract)
  can also write a sentence directly into your README.

## Known limitations

The generated Markdown uses the generic image label “Code Statistics”.
Readers may miss the SVG description when the card is embedded in a README.
For a static card, replace the label with the key figures. For automatic
updates, consider the Action's text format.

The classic card's summary can omit language percentages. Choose the
dashboard template with the language chart enabled to include them.
Check text contrast when overriding theme colors.

## Report a barrier

[Open a bug report](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/issues/new?template=bug_report.yml)
and describe what you tried, what happened and what you expected. Include
your browser or terminal and any assistive technology if relevant.
Use the generator's sample data to reproduce the problem. Keep tokens,
private repository names, source code and real reports out of public issues.
