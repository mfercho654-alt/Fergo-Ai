import React, { useEffect, useState } from "react";
import { X, Trash2 } from "lucide-react";

interface ProfileModalProps {
  isOpen: boolean;
  userName: string;
  voiceName: string;
  onSave: (userName: string, voiceName: string) => void;
  onClearHistory: () => void;
  onClose: () => void;
}

const VOICES = [
  { id: "Zephyr", label: "Zephyr (Natural y equilibrada)" },
  { id: "Kore", label: "Kore (Clara y profesional)" },
  { id: "Puck", label: "Puck (Dinámica y expresiva)" },
  { id: "Charon", label: "Charon (Grave y serena)" },
  { id: "Fenrir", label: "Fenrir (Profunda y firme)" },
];

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  userName,
  voiceName,
  onSave,
  onClearHistory,
  onClose,
}) => {
  const [nameInput, setNameInput] = useState(userName);
  const [voiceInput, setVoiceInput] = useState(voiceName);

  useEffect(() => {
    if (isOpen) {
      setNameInput(userName);
      setVoiceInput(voiceName);
    }
  }, [isOpen, userName, voiceName]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(nameInput.trim() || "Mr.", voiceInput);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Perfil y Preferencias de Fergo"
    >
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#090F20] p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-white">
            Preferencias de Fergo
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Cerrar preferencias"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Cómo te saluda Fergo
            </label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Mr."
              className="w-full h-11 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-[16px] sm:text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Voz de Fergo (Lectura y Live)
            </label>
            <select
              value={voiceInput}
              onChange={(e) => setVoiceInput(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-white/[0.05] border border-white/10 text-[16px] sm:text-sm text-white focus:outline-none focus:border-blue-500"
            >
              {VOICES.map((v) => (
                <option key={v.id} value={v.id} className="bg-[#090F20]">
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                onClearHistory();
                onClose();
              }}
              className="h-10 px-3.5 rounded-xl border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Borrar historial</span>
            </button>

            <button
              type="submit"
              className="h-10 px-5 rounded-xl bg-[#2E5BFF] hover:bg-blue-500 text-white text-sm font-medium transition-colors"
            >
              Guardar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
