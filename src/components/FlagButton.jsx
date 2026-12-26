/**
 * Report button.
 * @module components/FlagButton
 */
/**
 * @param {Object} props `onClick`.
 * @function FlagButton
 * @memberof module:components/FlagButton~
 */
const FlagButton = ({ onClick }) => {
    return (
        <button 
            className='button-secondary project-flag-button'
            onClick={onClick}
        >
            <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M5 21V4m0 2c4-3 9 3 14 0v10c-5 3-10-3-14 0" />
            </svg>
            Flag
        </button>
    );
};

export default FlagButton;