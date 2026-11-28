import { useEffect, useRef, useState } from 'react';
import BrandMark from './BrandMark';
import Icon from './ui/Icon';
import { IconButton } from './ui/Button';
import { navigationItems } from '../config/navigation';

function Sidebar({ currentPage, open, onClose, mobile, closeButtonRef, sidebarRef }) {
  return (
    <>
      <button
        className={`sidebar-backdrop ${open ? 'sidebar-backdrop--visible' : ''}`}
        type="button"
        onClick={onClose}
        aria-label="Close navigation"
        tabIndex={open ? 0 : -1}
      />
      <aside
        ref={sidebarRef}
        className={`sidebar ${open ? 'sidebar--open' : ''}`}
        aria-label="Application sidebar"
        aria-hidden={mobile && !open ? 'true' : undefined}
        aria-modal={mobile && open ? 'true' : undefined}
        role={mobile ? 'dialog' : undefined}
        inert={mobile && !open ? true : undefined}
      >
        <div className="sidebar__top">
          <BrandMark />
          <IconButton
            ref={closeButtonRef}
            icon="close"
            label="Close navigation"
            className="sidebar__close"
            onClick={onClose}
          />
        </div>
        <nav className="sidebar__nav" aria-label="Primary navigation">
          <p className="sidebar__label">Workspace</p>
          {navigationItems.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={`sidebar__link ${currentPage === item.id ? 'sidebar__link--active' : ''}`}
              aria-current={currentPage === item.id ? 'page' : undefined}
              onClick={onClose}
            >
              <Icon name={item.icon} size={20} />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
        <div className="sidebar__footer">
          <span className="sidebar__status-dot" aria-hidden="true" />
          <span>Academic year 2026–2027</span>
        </div>
      </aside>
    </>
  );
}

function TopHeader({ currentPage, onOpenNavigation, menuButtonRef }) {
  const item = navigationItems.find((candidate) => candidate.id === currentPage);
  return (
    <header className="top-header">
      <div className="top-header__leading">
        <IconButton
          ref={menuButtonRef}
          icon="menu"
          label="Open navigation"
          className="top-header__menu"
          onClick={onOpenNavigation}
        />
        <div className="top-header__context">
          <p>Student Records System</p>
          <div className="breadcrumb" aria-label="Breadcrumb">
            <span>Home</span>
            <Icon name="chevronRight" size={14} />
            <strong aria-current="page">{item?.label}</strong>
          </div>
        </div>
      </div>
      <div className="top-header__school-year">S.Y. 2026–2027</div>
    </header>
  );
}

function AppShell({ currentPage, mobileNavigationOpen, setMobileNavigationOpen, children }) {
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 64rem)').matches);
  const sidebarRef = useRef(null);
  const closeButtonRef = useRef(null);
  const menuButtonRef = useRef(null);
  const drawerWasOpenRef = useRef(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 64rem)');
    const handleChange = (event) => setMobile(event.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (!mobile || !mobileNavigationOpen) {
      if (drawerWasOpenRef.current) menuButtonRef.current?.focus();
      drawerWasOpenRef.current = false;
      return undefined;
    }

    drawerWasOpenRef.current = true;
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleDrawerKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileNavigationOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = [...sidebarRef.current.querySelectorAll(
        'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])'
      )].filter((element) => !element.hasAttribute('inert'));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleDrawerKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleDrawerKeyDown);
    };
  }, [mobile, mobileNavigationOpen, setMobileNavigationOpen]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <Sidebar
        currentPage={currentPage}
        open={mobileNavigationOpen}
        mobile={mobile}
        sidebarRef={sidebarRef}
        closeButtonRef={closeButtonRef}
        onClose={() => setMobileNavigationOpen(false)}
      />
      <div
        className="app-shell__workspace"
        inert={mobile && mobileNavigationOpen ? true : undefined}
        aria-hidden={mobile && mobileNavigationOpen ? 'true' : undefined}
      >
        <TopHeader
          currentPage={currentPage}
          menuButtonRef={menuButtonRef}
          onOpenNavigation={() => setMobileNavigationOpen(true)}
        />
        <main id="main-content" className="main-content" tabIndex="-1">
          {children}
        </main>
        <footer className="app-footer">
          <span>© {new Date().getFullYear()} Sphinx Highschool</span>
          <span>Student Records System</span>
        </footer>
      </div>
    </div>
  );
}

export default AppShell;
