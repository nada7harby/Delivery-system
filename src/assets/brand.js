// Brand assets resolved through Vite's asset pipeline.
//
// Referencing "/src/assets/..." as a runtime string only works in dev — those
// paths do not exist in a production build. Importing gives us a hashed,
// build-safe URL instead.
import logoUrl from "@/assets/img/logo/logo.png";
import logoFooterUrl from "@/assets/img/logo/logo2_footer.png";
import heroIllustrationUrl from "@/assets/Take Away-cuate.png";

export { logoUrl, logoFooterUrl, heroIllustrationUrl };
