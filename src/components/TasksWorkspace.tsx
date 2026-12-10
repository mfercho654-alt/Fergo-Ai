import React, { useState } from "react";
import {
  CheckCircle2,
  Circle,
  Clock,
  Play,
  Plus,
  Trash2,
  Loader2,
  ExternalLink,
  RotateCcw,
  X,
} from "lucide-react";
import { TaskItem } from "../types/fergo";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface TasksWorkspaceProps {
  tasks: TaskItem[];
  isPlanning: boolean;
  executingTaskId: string | null;
  taskError?: { message: string; onRetry: () => void } | null;
  onDismissError?: () => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onExecuteTask: (task: TaskItem) => void;
  onAddManualTask: (title: string) => void;
  onQuickPlanGoal: (goal: string) => void;
}

const GOAL_TEMPLATES = [
  "Lanzar una tienda online en 7 días",
  "Plan de estudio intensivo de Python e IA",
  "Organizar viaje de 5 días a Tokio",
];

export const TasksWorkspace: React.FC<TasksWorkspaceProps> = ({
  tasks,
  isPlanning,
  executingTaskId,
  taskError,
  onDismissError,
  onToggleTask,
  onDeleteTask,
  onExecuteTask,
  onAddManualTask,
  onQuickPlanGoal,
}) => {
  const [filter, setFilter] = useState<"all" | "pending" | "done">("all");
  const [manualTitle, setManualTitle] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filteredTasks = tasks.filter((t) => {
    if (filter === "pending") return !t.completed;
    if (filter === "done") return t.completed;
    return true;
  });

  const pendingCount = tasks.filter((t) => !t.completed).length;
  const completedCount = tasks.filter((t) => t.completed).length;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    onAddManualTask(manualTitle.trim());
    setManualTitle("");
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-1 sm:px-4 pt-6 sm:pt-8 pb-8 space-y-5">
      {/* Header & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-white">
            Espacio de Tareas
          </h2>
          <p className="text-xs text-slate-400 mt-1 tabular-nums">
            {pendingCount} pendientes · {completedCount} completadas
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-white/5 border border-white/10 self-start max-w-full overflow-x-auto">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              filter === "all"
                ? "bg-[#2E5BFF] text-white"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Todas
          </button>
          <button
            type="button"
            onClick={() => setFilter("pending")}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              filter === "pending"
                ? "bg-[#2E5BFF] text-white"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Pendientes
          </button>
          <button
            type="button"
            onClick={() => setFilter("done")}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              filter === "done"
                ? "bg-[#2E5BFF] text-white"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Completadas
          </button>
        </div>
      </div>

      {/* Quick Manual Add */}
      <form
        onSubmit={handleManualSubmit}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
      >
        <input
          type="text"
          value={manualTitle}
          onChange={(e) => setManualTitle(e.target.value)}
          placeholder="Agregar una tarea rápida..."
          className="flex-1 min-w-0 h-11 px-4 rounded-xl bg-white/[0.04] border border-white/10 text-[16px] sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500/60"
        />
        <button
          type="submit"
          className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Agregar</span>
        </button>
      </form>

      {isPlanning && (
        <div className="rounded-2xl border border-blue-500/30 bg-blue-950/20 p-4 flex items-center gap-3 text-sm text-blue-200">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>Fergo está estructurando tu plan de tareas paso a paso...</span>
        </div>
      )}

      {taskError && (
        <div className="rounded-2xl border border-rose-500/25 bg-rose-950/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-rose-200 leading-relaxed">
            {taskError.message}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={taskError.onRetry}
              disabled={isPlanning || Boolean(executingTaskId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-xs font-medium text-white transition-colors disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reintentar</span>
            </button>
            {onDismissError && (
              <button
                type="button"
                onClick={onDismissError}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-300/70 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Cerrar aviso"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Task List or Empty State */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-3xl border border-white/10 bg-white/[0.02] p-6 sm:p-8 text-center space-y-5">
          <div className="space-y-2 max-w-md mx-auto">
            <h3 className="font-display text-lg font-medium text-white">
              Planifica y ejecuta objetivos con Fergo
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Describe cualquier meta en la barra inferior y Fergo creará un plan estructurado por pasos que luego puede investigar y resolver por ti.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {GOAL_TEMPLATES.map((tpl) => (
              <button
                key={tpl}
                type="button"
                onClick={() => onQuickPlanGoal(tpl)}
                className="px-3.5 py-2.5 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-xs text-slate-200 transition-colors text-left"
              >
                {tpl}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((task) => {
            const isExecuting = executingTaskId === task.id;
            const isExpanded =
              expandedId === task.id || Boolean(task.aiDeliverable);
            const priorityLabel =
              task.priority === "alta"
                ? "Prioridad alta"
                : task.priority === "media"
                ? "Prioridad media"
                : "Prioridad baja";
            const priorityColor =
              task.priority === "alta"
                ? "text-rose-400"
                : task.priority === "media"
                ? "text-amber-400"
                : "text-emerald-400";

            return (
              <div
                key={task.id}
                className="rounded-2xl border border-white/10 bg-[#0B1122]/85 p-4 transition-colors hover:border-white/15"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="mt-0.5 min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 hover:text-blue-400 transition-colors shrink-0"
                    aria-label={
                      task.completed ? "Marcar pendiente" : "Marcar completada"
                    }
                  >
                    {task.completed ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(expandedId === task.id ? null : task.id)
                        }
                        className="text-left min-w-0 flex-1"
                      >
                        <h4
                          className={`text-sm sm:text-base font-medium break-words ${
                            task.completed
                              ? "line-through text-slate-500"
                              : "text-white"
                          }`}
                        >
                          {task.title}
                        </h4>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onExecuteTask(task)}
                          disabled={isExecuting}
                          className="h-9 px-3 rounded-lg bg-[#2E5BFF]/20 hover:bg-[#2E5BFF]/30 text-blue-300 text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
                        >
                          {isExecuting ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Ejecutando...</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5" />
                              <span>Ejecutar con IA</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task.id)}
                          className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-400 hover:bg-white/5 transition-colors"
                          aria-label="Eliminar tarea"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Clean unboxed metadata */}
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                      <span className={priorityColor}>{priorityLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{task.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {task.estimatedMinutes} min
                      </span>
                    </div>

                    {task.description && (
                      <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {task.description}
                      </p>
                    )}

                    {isExpanded && task.subtasks.length > 0 && (
                      <ul className="mt-3 space-y-1.5 pl-1 border-t border-white/5 pt-3">
                        {task.subtasks.map((st, idx) => (
                          <li
                            key={idx}
                            className="text-xs text-slate-300 flex items-start gap-2"
                          >
                            <span className="text-slate-500 font-mono">
                              {idx + 1}.
                            </span>
                            <span>{st}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {task.aiDeliverable && (
                      <div className="mt-4 pt-3 border-t border-white/10">
                        <p className="text-xs font-medium text-blue-300 mb-2">
                          Resultado generado por Fergo
                        </p>
                        <MarkdownRenderer content={task.aiDeliverable} />
                        {task.aiSources && task.aiSources.length > 0 && (
                          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                            <span>Fuentes:</span>
                            {task.aiSources.map((s) => (
                              <a
                                key={s.uri}
                                href={s.uri}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-blue-400 hover:underline"
                              >
                                <span className="truncate max-w-[200px]">
                                  {s.title}
                                </span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
