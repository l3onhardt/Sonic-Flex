import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}

export const Button: React.FC<ButtonProps> = ({ 
  children, 
  active = false, 
  variant = 'primary', 
  className = '', 
  ...props 
}) => {
  const baseStyles = "px-4 py-2 font-tech text-sm tracking-widest uppercase transition-all duration-200 border transform active:scale-95 backdrop-blur-sm";
  
  const variants = {
    primary: active 
      ? "bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-[0_0_15px_rgba(34,211,238,0.5)]" 
      : "bg-black/40 border-slate-700 text-slate-400 hover:border-cyan-500/50 hover:text-cyan-400",
    secondary: active
      ? "bg-fuchsia-500/20 border-fuchsia-400 text-fuchsia-300 shadow-[0_0_15px_rgba(232,121,249,0.5)]"
      : "bg-black/40 border-slate-700 text-slate-400 hover:border-fuchsia-500/50 hover:text-fuchsia-400",
    danger: "bg-red-500/10 border-red-900 text-red-500 hover:bg-red-500/20 hover:border-red-500"
  };

  return (
    <button 
      className={`${baseStyles} ${variants[variant]} ${className}`} 
      {...props}
    >
      {children}
    </button>
  );
};