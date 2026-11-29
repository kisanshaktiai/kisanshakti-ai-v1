import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Home, ArrowLeft, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntryFrame, ENTRY_PRIMARY, ENTRY_QUIET } from "@/living/EntryFrame";

const NotFound = () => {
  const location = useLocation();
  const { t } = useTranslation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <EntryFrame
      icon={Compass}
      title={t('error.notFound.title', 'Oops! Page not found')}
      subtitle={t('error.notFound.description', 'The page you are looking for might have been removed or is temporarily unavailable.')}
      topEnd={(
        <span className="inline-flex min-h-[32px] items-center rounded-full bg-background px-3 text-sm font-semibold text-muted-foreground ring-1 ring-inset ring-border">
          404
        </span>
      )}
    >
      <div className="space-y-3">
        <Button asChild className={ENTRY_PRIMARY}>
          <Link to="/app/home">
            <Home className="h-5 w-5 mr-2" aria-hidden="true" />
            {t('common.returnToHome', 'Return to Home')}
          </Link>
        </Button>
        <Button asChild variant="outline" className={`${ENTRY_QUIET} border-2`}>
          <Link to="/app">
            <ArrowLeft className="h-5 w-5 mr-2 rtl:rotate-180" aria-hidden="true" />
            {t('common.goBack', 'Go Back')}
          </Link>
        </Button>
      </div>
    </EntryFrame>
  );
};

export default NotFound;
