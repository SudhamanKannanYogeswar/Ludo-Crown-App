import { useEffect } from 'react';
import { ArrowLeft, Scale, ShieldCheck, Trash2 } from 'lucide-react';

const LEGAL_PATH_REGEX = /^\/(?:privacy(?:\.html)?|privacy-policy|disclaimer|terms|legal)\/?$/i;

export function isStandaloneLegalPath(pathname: string): boolean {
  return LEGAL_PATH_REGEX.test(pathname.trim());
}

export function StandaloneLegalPage() {
  useEffect(() => {
    document.title = 'Privacy Policy & Disclaimer — Ludo Crown';

    const pathLower = window.location.pathname.toLowerCase();
    const rawHash = window.location.hash.replace(/^#/, '').toLowerCase();

    const targetId =
      rawHash === 'disclaimer' || pathLower.includes('disclaimer')
        ? 'disclaimer'
        : rawHash === 'account-deletion' || rawHash === 'delete-account'
          ? 'account-deletion'
          : rawHash === 'contact'
            ? 'contact'
            : rawHash === 'privacy-policy'
              ? 'privacy-policy'
              : null;

    if (targetId) {
      window.requestAnimationFrame(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    }
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      try {
        window.history.replaceState(null, '', `${window.location.pathname}#${id}`);
      } catch {
        // Ignore history restrictions in embedded contexts
      }
    }
  };

  return (
    <div className="min-h-dvh bg-[#F8FAFC] text-[#111827] antialiased">
      <main className="max-w-[820px] mx-auto px-5 pt-8 pb-16">
        <header className="flex items-center justify-between gap-4 flex-wrap pb-5 border-b border-[#CBD5E1] mb-6">
          <a
            href="/"
            className="flex items-center gap-3 text-[#111827] no-underline hover:opacity-90 transition-opacity"
          >
            <img
              src="/pwa-192x192.png"
              alt="Ludo Crown"
              className="w-10 h-10 rounded-xl border border-[#CBD5E1]"
            />
            <div>
              <div className="font-display text-xl font-extrabold tracking-tight leading-tight">
                Ludo Crown
              </div>
              <div className="text-xs text-[#475569]">
                Privacy Policy &amp; Game Disclaimer · Updated November 2026
              </div>
            </div>
          </a>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-display font-bold no-underline transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Open Ludo Crown
          </a>
        </header>

        <nav
          aria-label="Legal document sections"
          className="flex flex-wrap items-center gap-2 mb-6"
        >
          <button
            type="button"
            onClick={() => scrollToSection('privacy-policy')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#1D4ED8] text-xs font-display font-bold text-[#111827] cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#1D4ED8]" />
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('disclaimer')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#0F766E] text-xs font-display font-bold text-[#111827] cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5 text-[#0F766E]" />
            Disclaimer &amp; Fair Play
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('account-deletion')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#DC2626] text-xs font-display font-bold text-[#111827] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 text-[#DC2626]" />
            Account Deletion
          </button>
        </nav>

        <section
          id="privacy-policy"
          className="bg-white border border-[#CBD5E1] rounded-2xl p-6 mb-5 space-y-4 scroll-mt-6"
        >
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111827] mb-2">
              Privacy Policy
            </h1>
            <p className="text-sm sm:text-[15px] text-[#475569] leading-relaxed">
              Ludo Crown respects your privacy. This Privacy Policy explains what information is
              collected when you play Ludo Crown on the web, Progressive Web App (PWA), Android, or
              iOS, how it is used, and how you can control or permanently delete your data.
            </p>
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-base font-extrabold text-[#111827]">
              1. Information We Collect
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-[15px] text-[#475569] leading-relaxed">
              <li>
                <strong className="text-[#111827]">Google Sign-In Account Data (Optional):</strong>{' '}
                You can play Offline Practice and Pass &amp; Play as a guest without signing in. If
                you sign in with Google to unlock online matchmaking, friends, tournaments, and
                cloud sync, Firebase Authentication provides your unique user ID (UID), display
                name, and verified email status.{' '}
                <strong className="text-[#111827]">
                  Your email address is never displayed publicly
                </strong>{' '}
                or shared with other players.
              </li>
              <li>
                <strong className="text-[#111827]">Public Gaming Profile &amp; Presence:</strong>{' '}
                Your chosen player display name, avatar, equipped board/dice cosmetics, match
                statistics (games played, wins, captures, ELO rating, league), and real-time
                lobby/in-match/offline presence are stored in Google Cloud Firestore so friends and
                opponents can play with you.
              </li>
              <li>
                <strong className="text-[#111827]">Multiplayer Rooms, Chat &amp; Invites:</strong>{' '}
                Room states, in-match quick chat/emote messages, friend connections, and room
                invitations (which automatically expire after 2 minutes) are stored in Firestore to
                deliver real-time gameplay.
              </li>
              <li>
                <strong className="text-[#111827]">Push Notification Tokens (Opt-In Only):</strong>{' '}
                If you explicitly enable notifications, a Firebase Cloud Messaging (FCM) device
                token and your alert preferences are stored privately for your account. You can turn
                off notifications at any time in your device settings or in the app.
              </li>
              <li>
                <strong className="text-[#111827]">Local Device Storage:</strong> Guest progress,
                audio mute state, arena backdrop theme, and ad privacy preferences are saved locally
                in browser/app storage on your device.
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-base font-extrabold text-[#111827]">
              2. Advertising &amp; Third-Party Services
            </h2>
            <p className="text-sm sm:text-[15px] text-[#475569] leading-relaxed">
              Ludo Crown uses trusted third-party services to operate online multiplayer and keep
              the game free to play:
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-[15px] text-[#475569] leading-relaxed">
              <li>
                <strong className="text-[#111827]">
                  Google Firebase (Authentication, Firestore, Cloud Messaging &amp; Analytics):
                </strong>{' '}
                Powers secure sign-in, cloud saves, real-time multiplayer tables, opt-in push
                alerts, and aggregated gameplay/app-health analytics (Google Analytics for
                Firebase).
              </li>
              <li>
                <strong className="text-[#111827]">Google AdMob (Mobile Apps):</strong> Displays a
                top adaptive banner, optional rewarded video ads (only when you choose to watch for
                virtual coins, gems, spins, or tickets), and occasional post-match interstitial
                breaks. AdMob may process device identifiers such as the Android Advertising ID (
                <code className="text-xs bg-[#F1F5F9] px-1 py-0.5 rounded">AD_ID</code>) in
                accordance with Google&apos;s privacy policies.
              </li>
            </ul>
            <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl p-4 text-sm text-[#334155]">
              <strong className="text-[#111827]">Privacy-First Default:</strong> Non-Personalized
              Ads are enabled by default in Ludo Crown. You can switch between Non-Personalized and
              Personalized ads at any time in{' '}
              <strong className="text-[#111827]">
                Profile &rarr; Legal &amp; Privacy &rarr; Ad Privacy Preferences
              </strong>
              .
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="font-display text-base font-extrabold text-[#111827]">
              3. Data Security &amp; Retention
            </h2>
            <p className="text-sm sm:text-[15px] text-[#475569] leading-relaxed">
              All data is transmitted over encrypted HTTPS/TLS connections. Private wallet balances,
              push tokens, and private room messages are protected by strict owner-scoped Firestore
              Security Rules. We retain your account data only while your account remains active.
            </p>
          </div>

          <div className="space-y-1.5">
            <h2 className="font-display text-base font-extrabold text-[#111827]">
              4. Children&apos;s Privacy
            </h2>
            <p className="text-sm sm:text-[15px] text-[#475569] leading-relaxed">
              Ludo Crown is a general-audience casual board game and is not knowingly directed to
              children under 13 years of age (or the applicable age of digital consent in your
              jurisdiction). We do not knowingly collect personal information from children under
              13.
            </p>
          </div>

          <div id="account-deletion" className="space-y-2 scroll-mt-6">
            <h2 className="font-display text-base font-extrabold text-[#111827]">
              5. Your Rights &amp; Account Deletion
            </h2>
            <p className="text-sm sm:text-[15px] text-[#475569] leading-relaxed">
              You can update your display name, change your ad personalization preference, disable
              notifications, or permanently delete your entire Ludo Crown account and cloud data
              directly inside the app at any time:
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-[15px] text-[#475569] leading-relaxed">
              <li>
                Open{' '}
                <strong className="text-[#111827]">
                  Ludo Crown &rarr; Profile (top-left avatar) &rarr; Legal, Privacy &amp; Fair Play
                  &rarr; Delete Account &amp; Data
                </strong>{' '}
                (available in both the mobile app and the web app).
              </li>
              <li>
                <strong className="text-[#111827]">Data Deleted Immediately:</strong> Deleting your
                account permanently removes your Firestore profile, virtual coin &amp; gem wallet,
                push notification subscription, friend connections, pending room invites, and
                Firebase Authentication account with zero retention period.
              </li>
              <li>
                <strong className="text-[#111827]">Already Uninstalled the App?</strong> You can
                delete your account directly from any browser by signing in via{' '}
                <a href="/" className="text-[#1D4ED8] font-semibold hover:underline">
                  Open Ludo Crown
                </a>{' '}
                (Profile &rarr; Legal &amp; Privacy &rarr; Delete Account &amp; Data), or by
                contacting the developer support email listed on the Google Play Store page with
                your account email address.
              </li>
            </ul>
          </div>
        </section>

        <section
          id="disclaimer"
          className="bg-white border border-[#CBD5E1] rounded-2xl p-6 mb-5 space-y-3 scroll-mt-6"
        >
          <h2 className="font-display text-xl font-extrabold text-[#111827]">
            Disclaimer &amp; Fair Play Notice
          </h2>
          <div className="p-4 rounded-xl bg-[#FEF9C3] border border-[#FACC15] text-[#713F12] text-sm leading-relaxed">
            <strong className="text-[#111827]">
              Virtual Currency Only — No Real-Money Gambling:
            </strong>{' '}
            All Coins, Gems, Entry Stakes, Tournament Prize Pools, Lucky Wheel rewards, and
            Cosmetics in Ludo Crown are 100% virtual in-game items with{' '}
            <strong className="text-[#111827]">zero real-world monetary value</strong>. They cannot
            be cashed out, redeemed, exchanged, or traded for real money, goods, or real-world
            prizes. Ludo Crown does not offer real-money gambling or wagering of any kind.
          </div>
          <ul className="list-disc pl-5 space-y-2 text-sm sm:text-[15px] text-[#475569] leading-relaxed">
            <li>
              <strong className="text-[#111827]">Entertainment Purpose:</strong> Ludo Crown is
              designed purely for casual tabletop entertainment and friendly competition.
            </li>
            <li>
              <strong className="text-[#111827]">Dice Fairness &amp; Smart Pity Timer:</strong> Dice
              rolls use standard 1-in-6 odds. To keep matches fun and prevent frustrating deadlocks,
              a transparent Smart Pity Timer gently assists players who experience multiple
              consecutive turns with zero legal moves.
            </li>
            <li>
              <strong className="text-[#111827]">Auto-Play &amp; Disconnect Policy:</strong> If a
              player disconnects or leaves a live online match, Auto-Play temporarily covers their
              turns so opponents are not stranded, and the player may rejoin at any time. To ensure
              fair play, matches completed under Auto-Play or exited early do not grant coins,
              trophies, or rating rewards.
            </li>
            <li>
              <strong className="text-[#111827]">AI Bot Players:</strong> Practice mode and unfilled
              online matchmaking seats may include automated AI bots, which are always clearly
              labeled on the board.
            </li>
            <li>
              <strong className="text-[#111827]">Independent Application:</strong> Ludo is a
              traditional public-domain board game derived from classic Pachisi. Ludo Crown is an
              independent game application and is not affiliated with, endorsed by, or sponsored by
              any other board game publisher.
            </li>
          </ul>
        </section>

        <section
          id="contact"
          className="bg-white border border-[#CBD5E1] rounded-2xl p-6 mb-5 space-y-2 scroll-mt-6"
        >
          <h2 className="font-display text-xl font-extrabold text-[#111827]">
            Contact &amp; Support
          </h2>
          <p className="text-sm sm:text-[15px] text-[#475569] leading-relaxed">
            If you have any questions about this Privacy Policy, fair play rules, or a data deletion
            request, please reach out using the developer support contact listed on the official
            Ludo Crown Google Play Store listing.
          </p>
        </section>

        <footer className="mt-8 pt-4 border-t border-[#CBD5E1] text-xs text-[#64748B]">
          &copy; 2026 Ludo Crown. All rights reserved. Package ID:{' '}
          <code className="bg-[#E2E8F0] px-1.5 py-0.5 rounded text-[#111827]">
            com.ludocrown.game
          </code>
          .
        </footer>
      </main>
    </div>
  );
}
