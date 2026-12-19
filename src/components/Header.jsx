import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Settings, LogOut } from "lucide-react";
import { useWorkout } from "../context/WorkoutContext";
import Modal from "./Modal";
import logo from "../logo-2.png";

const Header = () => {
  const { big3, logout, authUser } = useWorkout();
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/70 backdrop-blur-md border-b border-gray/70 px-4 py-2 safe-pad-top retro:lg:hidden">
      <Modal
        isOpen={confirmSignOut}
        onClose={() => setConfirmSignOut(false)}
        onConfirm={() => {
          setConfirmSignOut(false);
          logout();
        }}
        title="Sign out?"
        message={authUser?.email ? `You're signed in as ${authUser.email}.` : "You can sign back in any time."}
        confirmText="Sign out"
        cancelText="Stay signed in"
      />
      <div className="max-w-5xl mx-auto flex justify-between items-center">
        <Link to="/" className="flex items-center hover:opacity-70 transition-opacity" aria-label="Home">
          <img src={logo} alt="Project 1,000" className="h-9 logo-tint" />
        </Link>
        <div className="flex items-center gap-1">
          {big3.total > 0 && (
            <Link to="/" className="text-xs font-mono text-gray-dark px-2 py-1 rounded hover:bg-gray-light mr-1" title="Big 3 total">
              {big3.total.toLocaleString()} / {big3.goal.toLocaleString()}
            </Link>
          )}
          <Link to="/settings" aria-label="Settings" title="Settings" className="p-2 rounded-md hover:bg-gray-light">
            <Settings className="w-5 h-5" />
          </Link>
          <button
            onClick={() => setConfirmSignOut(true)}
            aria-label="Sign out"
            title="Sign out"
            className="p-2 rounded-btn hover:bg-gray-light flex items-center gap-1.5"
          >
            <LogOut className="w-5 h-5" />
            <span className="hidden sm:inline text-sm">Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
};

export default Header;
