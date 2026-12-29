# Sharing Code Statistics Analyzer

Drafts for review after the release candidate passes its checks. Confirm
the documented workflow pin, generator and links work on the default
branch before sharing. Use the sample card for demonstrations. Keep
private numbers, repository names, local paths and credentials off screen.

## Short demo

[Watch the 21-second walkthrough](../assets/generator-demo.gif) or follow
the steps below. The final card uses example history. Real growth starts
with a second daily snapshot.

1. Open the generator with sample data. Start with the Ocean dashboard
   and switch to a compact Forest card.
2. Hide the file count and copy the design link. Open it in a fresh tab
   to show that the recipient starts with sample data.
3. Select **GitHub Actions** and keep the weekly public configuration.
   Copy both markers into the README and download the YAML. Save it as
   `.github/workflows/code-statistics.yml` and run it from the Actions tab.
4. Preview the SVG in a sample README. A successful workflow updates it
   between the two markers.

Use the [sample dashboard](../examples/dashboard-ocean.svg) as the still
image. Suggested alt text is “Example profile card with 128,640 source
lines across 32 repositories, language shares and a 12-week growth chart.”

## Developer community post

**How do you keep a GitHub profile stats card working when a service goes down?**

I built Code Statistics Analyzer after the stats image on my profile
stopped loading. GitHub Actions now writes an SVG into the profile
repository. Visitors see the last successful card even if a scan fails.

You can preview six themes, pick a layout and copy a weekly workflow.
The sample works without a token. The counts cover the source in your
repositories, including code from other contributors. The local CLI can
also check which lines in a shared project you last changed.

[Try the generator from a checkout](https://github.com/CihatKOCAK/Code-Statistics-Analyzer#github-profile-card-generator)
or [read the counting rules](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/blob/main/docs/measurement.md).
Which files would you expect a counter to skip in your projects?

## Turkish post

**GitHub profilimdeki istatistik kartı bozulunca kendi kartımı geliştirdim.**

Code Statistics Analyzer, GitHub Actions ile profil deposuna bir SVG
kaydediyor. Sonraki ölçüm başarısız olursa son çalışan kart görünür kalıyor.
Kartta kod satırlarını, dillerin dağılımını ve zaman içindeki değişimi
gösterebiliyorsun.

Altı temayı örnek verilerle denemek için token gerekmiyor. Beğendiğin
tasarımı paylaşınca karşı tarafa yalnızca görünüm ayarları gidiyor.

[Türkçe kurulum rehberi](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/blob/main/README.tr.md)
üzerinden deneyebilirsin. Kurulumda hangi adımın daha anlaşılır olmasını isterdin?

## Follow-up

Share where project demos are welcome. Ask for a reproducible example
using synthetic data if someone reports an unexpected count. Record which
setup steps cause confusion and improve the relevant guide before posting
again. Keep the project link on user cards optional.
