import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Leaf, Sun, Droplets, Wind, Sprout, TreeDeciduous, CloudRain, Wheat } from "lucide-react";
import { useTranslation } from "react-i18next";

interface ScheduleLoadingOverlayProps {
  isLoading: boolean;
  cropName: string;
  farmingType: string;
}

const loadingSteps = [
  { icon: Sprout, key: "crop_requirements" },
  { icon: Sun, key: "weather" },
  { icon: Droplets, key: "irrigation" },
  { icon: Leaf, key: "nutrition" },
  { icon: TreeDeciduous, key: "growth" },
  { icon: CloudRain, key: "monsoon" },
  { icon: Wheat, key: "harvest" },
] as const;

export default function ScheduleLoadingOverlay({ isLoading, cropName, farmingType }: ScheduleLoadingOverlayProps) {
  const { t } = useTranslation();
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  useEffect(() => {
    if (!isLoading) return;

    const stepInterval = setInterval(() => {
      setCurrentStepIndex((prev) => (prev + 1) % loadingSteps.length);
    }, 2000);

    return () => clearInterval(stepInterval);
  }, [isLoading]);

  useEffect(() => {
    if (isLoading) {
      setCurrentStepIndex(0);
    }
  }, [isLoading]);

  // Critical flow guard: this overlay must never block land/crop/variety/date selection.
  if (!isLoading) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-background"
      >
        <div className="max-w-md w-full mx-4 space-y-6">
          {/* Main Animation Area */}
          <div className="relative flex justify-center items-center h-28">
            {/* Center icon - smooth crossfade between steps */}
            <div className="relative w-24 h-24 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center">
              <AnimatePresence mode="wait">
                {loadingSteps.map((step, index) => {
                  const Icon = step.icon;
                  return index === currentStepIndex ? (
                    <motion.div
                      key={index}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      transition={{ duration: 0.3 }}
                      className="absolute"
                    >
                      <Icon className="h-10 w-10 text-primary" />
                    </motion.div>
                  ) : null;
                })}
              </AnimatePresence>
            </div>
          </div>

          {/* Crop & Farming Type */}
          <div className="text-center">
            <p className="lf-head text-foreground">{cropName}</p>
            <p className="lf-lab text-primary">{t(`schedule.loading_overlay.farming_type.${farmingType}`, { defaultValue: farmingType })}</p>
          </div>

          {/* Single Step Display - smooth transition */}
          <div className="h-12 flex items-center justify-center">
            <AnimatePresence mode="wait">
              {loadingSteps.map((step, index) => {
                const Icon = step.icon;
                return index === currentStepIndex ? (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.3 }}
                    className="flex items-center gap-3 px-4 py-2 rounded-full border border-border bg-card"
                  >
                    <Icon className="h-5 w-5 text-primary" />
                    <span className="lf-lab text-foreground">
                      {t(`schedule.loading_overlay.steps.${step.key}`)}
                    </span>
                  </motion.div>
                ) : null;
              })}
            </AnimatePresence>
          </div>

          {/* Progress Dots */}
          <div className="flex justify-center gap-1.5">
            {loadingSteps.map((_, i) => (
              <motion.div
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === currentStepIndex
                    ? "w-6 bg-primary"
                    : i < currentStepIndex
                      ? "w-1.5 bg-primary/50"
                      : "w-1.5 bg-muted"
                }`}
              />
            ))}
          </div>

          {/* Loading indicator */}
          <div className="flex justify-center items-center gap-2 lf-cap text-muted-foreground">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              className="w-3 h-3 border-2 border-primary/30 border-t-primary rounded-full"
            />
            <span>
              {t('schedule.loading_overlay.preparing')}
            </span>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}