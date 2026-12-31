import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';

export function Toast({ message }: { message: string | null }) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 30, opacity: 0 }}
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 bg-slate-900/95 border border-cyan-500/40 text-slate-100 px-4 py-2.5 rounded-xl shadow-2xl text-sm font-medium"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          {message}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
