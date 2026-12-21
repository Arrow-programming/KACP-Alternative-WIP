const FlagButton = ({ onClick }) => {
    return (
        <button 
            className='project-flag-button'
            onClick={onClick}
        >
            Flag
        </button>
    );
};

export default FlagButton;