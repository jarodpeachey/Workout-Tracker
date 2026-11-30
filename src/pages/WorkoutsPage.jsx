import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import WorkoutEditor from "../components/WorkoutEditor";
import CustomWorkoutCard from "../components/CustomWorkoutCard";

const WorkoutsPage = () => {
  const [creating, setCreating] = useState(false);
  const [params, setParams] = useSearchParams();
  const { workouts, shouldOpenAddWorkout, setShouldOpenAddWorkout } = useWorkout();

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
        <button onClick={() => setCreating(true)} className="btn btn-sm flex items-center gap-2">
          <Plus className="w-4 h-4" /> New
        </button>
      </div>
      <p className="text-gray-dark mb-5">Templates of exercises you can drop onto any day of your schedule.</p>
      {creating && <WorkoutEditor open onClose={() => setCreating(false)} />}
      <div className="space-y-4">
        {workouts.length === 0 ? (
          <div className="card text-center py-10">
            <p className="text-gray-dark mb-4">No workouts yet. A workout is a list of exercises, like “Push” or “Legs”.</p>
            <button onClick={() => setCreating(true)} className="btn">
              Create your first workout
            </button>
          </div>
        ) : (
          [...workouts].sort((a, b) => a.name.localeCompare(b.name)).map((w) => <CustomWorkoutCard key={w.id} workout={w} />)
        )}
      </div>
    </div>
  );
};

export default WorkoutsPage;
