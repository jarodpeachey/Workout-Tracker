import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import WorkoutEditor from "../components/WorkoutEditor";
import CustomWorkoutCard from "../components/CustomWorkoutCard";
import { useLibraryTrip } from "../lib/libraryTrip";

const WorkoutsPage = () => {
  const [creating, setCreating] = useState(false);
  const [params, setParams] = useSearchParams();
  const { workouts, shouldOpenAddWorkout, setShouldOpenAddWorkout } = useWorkout();
  // Back from the Exercise Library: the workout you were building, as you left it
  const [resume, clearResume] = useLibraryTrip((t) => t.kind === "workout");
  const resumeWorkout = resume?.workoutId ? workouts.find((w) => String(w.id) === String(resume.workoutId)) : null;

  useEffect(() => {
    if (shouldOpenAddWorkout || params.get("new")) {
      setCreating(true);
      setShouldOpenAddWorkout(false);
      if (params.get("new")) {
        params.delete("new");
        setParams(params, { replace: true });
      }
    }
  }, [shouldOpenAddWorkout, setShouldOpenAddWorkout, params, setParams]);

  return (
    <div className="max-w-4xl mx-auto p-4 pt-6">
      <div className="flex justify-between items-center mb-1">
        <h2>Workouts</h2>
        <button onClick={() => setCreating(true)} data-tour="new-workout" className="btn btn-sm flex items-center">
          <Plus className="w-4 h-4" /> New
        </button>
      </div>
      <p className="text-gray-dark mb-5">Lists of exercises to put on your schedule.</p>
      {creating && <WorkoutEditor open onClose={() => setCreating(false)} />}
      {resume && (!resume.workoutId || resumeWorkout) && (
        <WorkoutEditor open onClose={clearResume} workout={resumeWorkout} draft={resume.draft} offer={resume.added} />
      )}
      <div className="space-y-4">
        {workouts.length === 0 ? (
          <div className="card text-center py-10">
            <p className="text-gray-dark mb-4">No workouts yet. Try “Push” or “Legs”.</p>
            <button onClick={() => setCreating(true)} className="btn">
              Create your first workout
            </button>
          </div>
        ) : (
          workouts.map((w) => <CustomWorkoutCard key={w.id} workout={w} />)
        )}
      </div>
    </div>
  );
};

export default WorkoutsPage;
