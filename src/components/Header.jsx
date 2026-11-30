import React from "react";
import { Link } from "react-router-dom";
import { Settings } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import logo from "../logo-2.png";

const Header = () => {
  const { big3 } = useWorkout();
  return (
    <header className="bg-white border-b border-gray px-4 py-2">
      <div className="max-w-5xl mx-auto flex justify-between items-center">
        <Link to="/" className="flex items-center hover:opacity-70 transition-opacity" aria-label="Home">
          <img src={logo} alt="Project 1,000" className="h-9" />
        </Link>
        <div className="flex items-center gap-2">
          {big3.total > 0 && (
            <Link to="/" className="text-xs font-mono text-gray-dark px-2 py-1 rounded hover:bg-gray-light" title="Big 3 total">
              {big3.total.toLocaleString()} / {big3.goal.toLocaleString()}
            </Link>
          )}
          <Link to="/settings" aria-label="Settings" className="p-2 rounded-md hover:bg-gray-light">
            <Settings className="w-5 h-5" />
          </Link>
        </div>
      </div>
    </header>
  );
};

export default Header;
